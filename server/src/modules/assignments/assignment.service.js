import {
  ASSIGNMENT_STATUS,
  ROLES,
  VEHICLE_STATUS,
} from '@fleetsphere/shared/constants';
import { Assignment } from './assignment.model.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Driver } from '../drivers/driver.model.js';
import { MaintenanceRecord } from '../maintenance/maintenance.model.js';
import { Trip } from '../trips/trip.model.js';
import { validateDriverEligibility } from '../drivers/driver.service.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { createNotification } from '../notifications/notification.service.js';
import { withTransaction } from '../../database/connection.js';
import { withResourceLocks } from '../../utils/lock.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, toObjectId } from '../../utils/scope.js';

export async function listAssignments(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER) {
    if (!user.driverId) {
      return { items: [], meta: { page: 1, limit: 20, total: 0 } };
    }
    filter.driverId = toObjectId(user.driverId, 'driverId');
  }

  if (query.vehicleId) filter.vehicleId = toObjectId(query.vehicleId, 'vehicleId');
  if (query.driverId && user.role !== ROLES.DRIVER) filter.driverId = toObjectId(query.driverId, 'driverId');
  if (query.status) filter.status = query.status;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ purpose: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(query, ['startTime', 'endTime', 'status', 'createdAt'], 'startTime');

  const [items, total] = await Promise.all([
    Assignment.find(filter)
      .populate('vehicleId', 'registrationNumber make model vehicleType status')
      .populate('driverId', 'firstName lastName employeeCode licenseClasses')
      .populate('branchId', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Assignment.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getAssignmentById(user, id) {
  const assignment = await Assignment.findById(toObjectId(id, 'assignmentId'))
    .populate('vehicleId', 'registrationNumber make model vehicleType status currentOdometer')
    .populate('driverId', 'firstName lastName employeeCode licenseClasses licenseExpiry')
    .populate('branchId', 'name code')
    .lean();

  if (!assignment) throw new NotFoundError('Assignment not found');
  assertRecordScope(user, assignment);

  if (user.role === ROLES.DRIVER && String(assignment.driverId?._id || assignment.driverId) !== String(user.driverId)) {
    throw new ForbiddenError('Drivers may only view their own assignments');
  }

  return assignment;
}

/**
 * Creates a vehicle-driver assignment using deterministic resource locks + DB transactions
 * so concurrent requests cannot double-book either the vehicle or the driver.
 */
export async function createAssignment(user, payload, context) {
  const startTime = new Date(payload.startTime);
  const endTime = new Date(payload.endTime);

  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime()) || endTime <= startTime) {
    throw new BadRequestError('Invalid assignment window: endTime must be strictly after startTime');
  }

  const vehicleObjectId = toObjectId(payload.vehicleId, 'vehicleId');
  const driverObjectId = toObjectId(payload.driverId, 'driverId');

  return withResourceLocks([`vehicle:${vehicleObjectId}`, `driver:${driverObjectId}`], () =>
    withTransaction(async (session) => {
      const vQuery = Vehicle.findById(vehicleObjectId);
      const dQuery = Driver.findById(driverObjectId);
      if (session) {
        vQuery.session(session);
        dQuery.session(session);
      }

      const [vehicle, driver] = await Promise.all([vQuery, dQuery]);
      if (!vehicle) throw new NotFoundError('Vehicle not found');
      if (!driver) throw new NotFoundError('Driver not found');

      assertRecordScope(user, vehicle);
      assertRecordScope(user, driver);

      if (String(vehicle.organizationId) !== String(driver.organizationId)) {
        throw new BadRequestError('Vehicle and driver must belong to the same organization');
      }
      if (String(vehicle.branchId) !== String(driver.branchId)) {
        throw new BadRequestError('Vehicle and driver must belong to the same branch for assignment');
      }

      if (
        vehicle.status === VEHICLE_STATUS.INACTIVE ||
        vehicle.status === VEHICLE_STATUS.RETIRED
      ) {
        throw new ConflictError(`Vehicle cannot be assigned while status is ${vehicle.status}`);
      }

      const now = new Date();
      if (vehicle.status === VEHICLE_STATUS.MAINTENANCE && startTime <= new Date(now.getTime() + 60 * 60 * 1000)) {
        throw new ConflictError('Vehicle is currently under MAINTENANCE and cannot be assigned for immediate operation');
      }

      // Check driver eligibility & license compatibility
      const eligibility = await validateDriverEligibility(driver, {
        organizationId: vehicle.organizationId,
        branchId: vehicle.branchId,
        vehicleType: vehicle.vehicleType,
        checkTime: endTime,
        session,
      });

      if (!eligibility.eligible) {
        throw new ConflictError(`Driver is not eligible for this assignment: ${eligibility.reasons.join('; ')}`);
      }

      // Check overlapping active/scheduled maintenance on vehicle
      const maintQuery = MaintenanceRecord.findOne({
        vehicleId: vehicle._id,
        status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
        scheduledDate: { $gte: startTime, $lt: endTime },
      });
      if (session) maintQuery.session(session);
      const maintConflict = await maintQuery;
      if (maintConflict) {
        throw new ConflictError('Vehicle has scheduled or active maintenance during the requested assignment window');
      }

      // Check overlapping assignments for vehicle and driver: [startA, endA) overlaps [startB, endB) iff startA < endB && endA > startB
      const overlapFilter = {
        organizationId: vehicle.organizationId,
        status: { $in: [ASSIGNMENT_STATUS.SCHEDULED, ASSIGNMENT_STATUS.ACTIVE] },
        startTime: { $lt: endTime },
        endTime: { $gt: startTime },
      };

      const vConflictQuery = Assignment.findOne({ ...overlapFilter, vehicleId: vehicle._id }).select('_id startTime endTime');
      const dConflictQuery = Assignment.findOne({ ...overlapFilter, driverId: driver._id }).select('_id startTime endTime');
      if (session) {
        vConflictQuery.session(session);
        dConflictQuery.session(session);
      }

      const [vehicleConflict, driverConflict] = await Promise.all([vConflictQuery, dConflictQuery]);

      if (vehicleConflict) {
        throw new ConflictError('Vehicle is already reserved during the requested time window', {
          conflictingAssignmentId: String(vehicleConflict._id),
        });
      }
      if (driverConflict) {
        throw new ConflictError('Driver already has an overlapping assignment during the requested time window', {
          conflictingAssignmentId: String(driverConflict._id),
        });
      }

      const startsImmediately = startTime <= new Date(now.getTime() + 5 * 60 * 1000) && endTime > now;
      const initialStatus = startsImmediately ? ASSIGNMENT_STATUS.ACTIVE : ASSIGNMENT_STATUS.SCHEDULED;

      // Optimistic reservation-version guard: ensures multi-instance write conflict detection inside transactions
      const vehicleLeaseUpdate = {
        $inc: { reservationVersion: 1 },
        ...(startsImmediately && vehicle.status === VEHICLE_STATUS.AVAILABLE
          ? { $set: { status: VEHICLE_STATUS.ASSIGNED } }
          : {}),
      };
      const leasedVehicle = await Vehicle.findOneAndUpdate(
        { _id: vehicle._id, reservationVersion: vehicle.reservationVersion ?? 0 },
        vehicleLeaseUpdate,
        { new: true, session: session || undefined }
      );
      if (!leasedVehicle) {
        throw new ConflictError('Vehicle reservation state changed concurrently; please retry');
      }

      const leasedDriver = await Driver.findOneAndUpdate(
        { _id: driver._id, reservationVersion: driver.reservationVersion ?? 0 },
        { $inc: { reservationVersion: 1 } },
        { new: true, session: session || undefined }
      );
      if (!leasedDriver) {
        throw new ConflictError('Driver reservation state changed concurrently; please retry');
      }

      const docPayload = {
        organizationId: vehicle.organizationId,
        branchId: vehicle.branchId,
        vehicleId: vehicle._id,
        driverId: driver._id,
        startTime,
        endTime,
        purpose: payload.purpose,
        status: initialStatus,
        createdBy: user.id,
      };

      let created;
      if (session) {
        [created] = await Assignment.create([docPayload], { session });
      } else {
        created = await Assignment.create(docPayload);
      }

      await recordAuditEvent({
        actor: user,
        organizationId: vehicle.organizationId,
        branchId: vehicle.branchId,
        action: 'ASSIGNMENT_CREATED',
        resourceType: 'Assignment',
        resourceId: created._id,
        changes: {
          after: {
            vehicleId: String(vehicle._id),
            driverId: String(driver._id),
            startTime,
            endTime,
            status: initialStatus,
          },
        },
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        session,
      });

      if (driver.userId) {
        await createNotification({
          organizationId: vehicle.organizationId,
          branchId: vehicle.branchId,
          userId: driver.userId,
          type: 'ASSIGNMENT_CREATED',
          title: 'New Vehicle Assignment',
          message: `You have been assigned to ${vehicle.make} ${vehicle.model} (${vehicle.registrationNumber}) for "${payload.purpose}".`,
          resourceType: 'Assignment',
          resourceId: created._id,
          session,
        });
      }

      return created.toObject();
    })
  );
}

export async function cancelAssignment(user, id, { reason }, context) {
  const assignment = await Assignment.findById(toObjectId(id, 'assignmentId'));
  if (!assignment) throw new NotFoundError('Assignment not found');
  assertRecordScope(user, assignment);

  if ([ASSIGNMENT_STATUS.COMPLETED, ASSIGNMENT_STATUS.CANCELLED].includes(assignment.status)) {
    throw new ConflictError(`Assignment is already ${assignment.status}`);
  }

  const activeTrip = await Trip.exists({
    assignmentId: assignment._id,
    status: 'IN_PROGRESS',
  });
  if (activeTrip) {
    throw new ConflictError('Cannot cancel an assignment while its trip is IN_PROGRESS');
  }

  const previousStatus = assignment.status;
  assignment.status = ASSIGNMENT_STATUS.CANCELLED;
  assignment.cancelledReason = reason;
  await assignment.save();

  // Release vehicle back to AVAILABLE if no other active assignment exists
  const vehicle = await Vehicle.findById(assignment.vehicleId);
  if (vehicle && vehicle.status === VEHICLE_STATUS.ASSIGNED) {
    const otherActive = await Assignment.exists({
      vehicleId: vehicle._id,
      _id: { $ne: assignment._id },
      status: ASSIGNMENT_STATUS.ACTIVE,
    });
    if (!otherActive) {
      vehicle.status = VEHICLE_STATUS.AVAILABLE;
      await vehicle.save();
    }
  }

  await recordAuditEvent({
    actor: user,
    organizationId: assignment.organizationId,
    branchId: assignment.branchId,
    action: 'ASSIGNMENT_CANCELLED',
    resourceType: 'Assignment',
    resourceId: assignment._id,
    changes: { before: { status: previousStatus }, after: { status: assignment.status, reason } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return assignment.toObject();
}
