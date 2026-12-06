import { ROLES, VEHICLE_STATUS, VEHICLE_TRANSITIONS } from '@fleetsphere/shared/constants';
import { Vehicle } from './vehicle.model.js';
import { Branch } from '../branches/branch.model.js';
import { Assignment } from '../assignments/assignment.model.js';
import { Trip } from '../trips/trip.model.js';
import { MaintenanceRecord } from '../maintenance/maintenance.model.js';
import { FuelRecord } from '../fuel/fuel.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, resolveScope, toObjectId } from '../../utils/scope.js';

export async function listVehicles(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER) {
    if (!user.driverId) {
      return { items: [], meta: { page: 1, limit: 20, total: 0 } };
    }
    const activeAssignments = await Assignment.find({
      organizationId: filter.organizationId,
      driverId: toObjectId(user.driverId, 'driverId'),
      status: { $in: ['SCHEDULED', 'ACTIVE'] },
    })
      .select('vehicleId')
      .lean();
    const vehicleIds = activeAssignments.map((a) => a.vehicleId);
    filter._id = { $in: vehicleIds };
  }

  if (query.status) filter.status = query.status;
  if (query.vehicleType) filter.vehicleType = query.vehicleType;
  if (query.fuelType) filter.fuelType = query.fuelType;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ registrationNumber: rx }, { make: rx }, { model: rx }, { vin: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(
    query,
    ['registrationNumber', 'make', 'model', 'year', 'currentOdometer', 'status', 'createdAt'],
    'createdAt'
  );

  const [items, total] = await Promise.all([
    Vehicle.find(filter).populate('branchId', 'name code').sort(sort).skip(skip).limit(limit).lean(),
    Vehicle.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getVehicleById(user, id) {
  const vehicle = await Vehicle.findById(toObjectId(id, 'vehicleId'))
    .populate('branchId', 'name code city')
    .populate('organizationId', 'name code')
    .lean();
  if (!vehicle) throw new NotFoundError('Vehicle not found');

  assertRecordScope(user, vehicle);

  if (user.role === ROLES.DRIVER) {
    const assigned = await Assignment.exists({
      vehicleId: vehicle._id,
      driverId: user.driverId,
      status: { $in: ['SCHEDULED', 'ACTIVE'] },
    });
    if (!assigned) {
      throw new ForbiddenError('Drivers may only view vehicles currently assigned to them');
    }
  }

  return vehicle;
}

export async function getVehicleHistory(user, id) {
  const vehicle = await getVehicleById(user, id);
  const [assignments, trips, maintenance, fuel] = await Promise.all([
    Assignment.find({ vehicleId: vehicle._id })
      .populate('driverId', 'firstName lastName employeeCode')
      .sort({ startTime: -1 })
      .limit(20)
      .lean(),
    Trip.find({ vehicleId: vehicle._id })
      .populate('driverId', 'firstName lastName')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    MaintenanceRecord.find({ vehicleId: vehicle._id }).sort({ scheduledDate: -1 }).limit(20).lean(),
    FuelRecord.find({ vehicleId: vehicle._id }).sort({ fueledAt: -1 }).limit(20).lean(),
  ]);

  return { vehicle, assignments, trips, maintenance, fuel };
}

export async function createVehicle(user, payload, context) {
  const scope = resolveScope(user, payload.organizationId, payload.branchId);
  if (!scope.organizationId) {
    throw new BadRequestError('organizationId is required');
  }
  const branchId = scope.branchId || toObjectId(payload.branchId, 'branchId');
  const branch = await Branch.findOne({ _id: branchId, organizationId: scope.organizationId, isActive: true });
  if (!branch) {
    throw new BadRequestError('Specified branch does not exist or is inactive in this organization');
  }

  const vehicle = await Vehicle.create({
    ...payload,
    organizationId: branch.organizationId,
    branchId: branch._id,
    createdBy: user.id,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: vehicle.organizationId,
    branchId: vehicle.branchId,
    action: 'VEHICLE_CREATED',
    resourceType: 'Vehicle',
    resourceId: vehicle._id,
    changes: { after: { registrationNumber: vehicle.registrationNumber, make: vehicle.make, model: vehicle.model } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return vehicle.toObject();
}

export async function updateVehicle(user, id, payload, context) {
  const vehicle = await Vehicle.findById(toObjectId(id, 'vehicleId'));
  if (!vehicle) throw new NotFoundError('Vehicle not found');

  assertRecordScope(user, vehicle);

  if (payload.branchId && String(payload.branchId) !== String(vehicle.branchId)) {
    if (user.role === ROLES.BRANCH_MANAGER) {
      throw new ForbiddenError('Branch managers cannot transfer vehicles to another branch');
    }
    const branch = await Branch.findOne({
      _id: toObjectId(payload.branchId, 'branchId'),
      organizationId: vehicle.organizationId,
      isActive: true,
    });
    if (!branch) {
      throw new BadRequestError('Target branch not found in organization');
    }
  }

  if (payload.currentOdometer !== undefined && payload.currentOdometer < vehicle.currentOdometer) {
    throw new BadRequestError('Odometer reading cannot decrease below current recorded odometer');
  }

  const before = {
    branchId: vehicle.branchId,
    currentOdometer: vehicle.currentOdometer,
    insuranceExpiry: vehicle.insuranceExpiry,
  };
  Object.assign(vehicle, payload);
  await vehicle.save();

  await recordAuditEvent({
    actor: user,
    organizationId: vehicle.organizationId,
    branchId: vehicle.branchId,
    action: 'VEHICLE_UPDATED',
    resourceType: 'Vehicle',
    resourceId: vehicle._id,
    changes: { before, after: { branchId: vehicle.branchId, currentOdometer: vehicle.currentOdometer } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return vehicle.toObject();
}

export async function transitionVehicleStatus(user, id, { status, reason }, context) {
  const vehicle = await Vehicle.findById(toObjectId(id, 'vehicleId'));
  if (!vehicle) throw new NotFoundError('Vehicle not found');

  assertRecordScope(user, vehicle);

  const allowedNext = VEHICLE_TRANSITIONS[vehicle.status] || [];
  if (!allowedNext.includes(status)) {
    throw new ConflictError(`Invalid vehicle status transition from ${vehicle.status} to ${status}`);
  }

  if (status === VEHICLE_STATUS.INACTIVE || status === VEHICLE_STATUS.RETIRED) {
    const activeTrip = await Trip.exists({
      vehicleId: vehicle._id,
      status: { $in: ['SCHEDULED', 'IN_PROGRESS'] },
    });
    if (activeTrip) {
      throw new ConflictError('Cannot deactivate or retire a vehicle with an active or scheduled trip');
    }
    const activeAssignment = await Assignment.exists({
      vehicleId: vehicle._id,
      status: { $in: ['SCHEDULED', 'ACTIVE'] },
      endTime: { $gt: new Date() },
    });
    if (activeAssignment) {
      throw new ConflictError('Cannot deactivate or retire a vehicle with an active or upcoming assignment');
    }
  }

  const previousStatus = vehicle.status;
  vehicle.status = status;
  await vehicle.save();

  await recordAuditEvent({
    actor: user,
    organizationId: vehicle.organizationId,
    branchId: vehicle.branchId,
    action: 'VEHICLE_STATUS_CHANGED',
    resourceType: 'Vehicle',
    resourceId: vehicle._id,
    changes: { before: { status: previousStatus }, after: { status } },
    metadata: { reason: reason || null },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return vehicle.toObject();
}
