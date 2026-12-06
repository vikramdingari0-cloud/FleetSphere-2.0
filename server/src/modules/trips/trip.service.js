import crypto from 'node:crypto';
import {
  ASSIGNMENT_STATUS,
  ROLES,
  TRIP_STATUS,
  TRIP_TRANSITIONS,
  VEHICLE_STATUS,
} from '@fleetsphere/shared/constants';
import { Trip } from './trip.model.js';
import { TripEvent } from './tripEvent.model.js';
import { Assignment } from '../assignments/assignment.model.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Driver } from '../drivers/driver.model.js';
import { Organization } from '../organizations/organization.model.js';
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

function generateTripReference() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TRP-${datePart}-${rand}`;
}

export async function listTrips(user, query = {}) {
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
    filter.$or = [
      { tripReference: rx },
      { 'origin.address': rx },
      { 'destination.address': rx },
    ];
  }

  const { page, limit, skip, sort } = parsePagination(
    query,
    ['tripReference', 'plannedStartAt', 'plannedCompletionAt', 'status', 'createdAt'],
    'createdAt'
  );

  const [items, total] = await Promise.all([
    Trip.find(filter)
      .populate('vehicleId', 'registrationNumber make model vehicleType currentOdometer status')
      .populate('driverId', 'firstName lastName employeeCode')
      .populate('branchId', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Trip.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getTripById(user, id) {
  const trip = await Trip.findById(toObjectId(id, 'tripId'))
    .populate('vehicleId', 'registrationNumber make model vehicleType currentOdometer status')
    .populate('driverId', 'firstName lastName employeeCode phone licenseClasses')
    .populate('branchId', 'name code')
    .populate('assignmentId', 'purpose startTime endTime status')
    .lean();

  if (!trip) throw new NotFoundError('Trip not found');
  assertRecordScope(user, trip);

  if (user.role === ROLES.DRIVER && String(trip.driverId?._id || trip.driverId) !== String(user.driverId)) {
    throw new ForbiddenError('Drivers may only view their own assigned trips');
  }

  const events = await TripEvent.find({ tripId: trip._id })
    .populate('actorId', 'firstName lastName role')
    .sort({ occurredAt: 1 })
    .lean();

  return { ...trip, events };
}

export async function createTrip(user, payload, context) {
  const vehicle = await Vehicle.findById(toObjectId(payload.vehicleId, 'vehicleId'));
  if (!vehicle) throw new NotFoundError('Vehicle not found');
  const driver = await Driver.findById(toObjectId(payload.driverId, 'driverId'));
  if (!driver) throw new NotFoundError('Driver not found');

  assertRecordScope(user, vehicle);
  assertRecordScope(user, driver);

  if (String(vehicle.organizationId) !== String(driver.organizationId) || String(vehicle.branchId) !== String(driver.branchId)) {
    throw new BadRequestError('Vehicle and driver must belong to the same organization and branch');
  }

  let assignment = null;
  if (payload.assignmentId) {
    assignment = await Assignment.findById(toObjectId(payload.assignmentId, 'assignmentId'));
    if (!assignment) throw new NotFoundError('Referenced assignment not found');
    if (
      String(assignment.vehicleId) !== String(vehicle._id) ||
      String(assignment.driverId) !== String(driver._id) ||
      assignment.status === ASSIGNMENT_STATUS.CANCELLED
    ) {
      throw new BadRequestError('Assignment must match vehicle and driver and must not be cancelled');
    }
  }

  const tripRef = payload.tripReference || generateTripReference();
  const initialStatus = payload.status || (assignment ? TRIP_STATUS.SCHEDULED : TRIP_STATUS.PLANNED);

  const trip = await Trip.create({
    organizationId: vehicle.organizationId,
    branchId: vehicle.branchId,
    tripReference: tripRef,
    assignmentId: assignment ? assignment._id : null,
    vehicleId: vehicle._id,
    driverId: driver._id,
    origin: payload.origin,
    destination: payload.destination,
    stops: payload.stops || [],
    plannedDistanceKm: payload.plannedDistanceKm ?? null,
    plannedStartAt: payload.plannedStartAt,
    plannedCompletionAt: payload.plannedCompletionAt,
    status: initialStatus,
    notes: payload.notes || '',
    createdBy: user.id,
  });

  if (assignment && !assignment.tripId) {
    assignment.tripId = trip._id;
    await assignment.save();
  }

  await TripEvent.create({
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    tripId: trip._id,
    eventType: initialStatus === TRIP_STATUS.SCHEDULED ? 'TRIP_SCHEDULED' : 'TRIP_CREATED',
    actorId: user.id,
    location: trip.origin,
    notes: `Trip ${trip.tripReference} created`,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    action: 'TRIP_CREATED',
    resourceType: 'Trip',
    resourceId: trip._id,
    changes: { after: { tripReference: trip.tripReference, status: trip.status } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return trip.toObject();
}

export async function startTrip(user, id, payload, context) {
  const tripId = toObjectId(id, 'tripId');

  return withResourceLocks([`trip:${tripId}`], () =>
    withTransaction(async (session) => {
      const tripQuery = Trip.findById(tripId);
      if (session) tripQuery.session(session);
      const trip = await tripQuery;
      if (!trip) throw new NotFoundError('Trip not found');

      assertRecordScope(user, trip);

      if (user.role === ROLES.DRIVER && String(trip.driverId) !== String(user.driverId)) {
        throw new ForbiddenError('Drivers may only start trips assigned to them');
      }

      const allowedNext = TRIP_TRANSITIONS[trip.status] || [];
      if (!allowedNext.includes(TRIP_STATUS.IN_PROGRESS)) {
        throw new ConflictError(`Trip in status ${trip.status} cannot be started`);
      }

      const vQuery = Vehicle.findById(trip.vehicleId);
      const dQuery = Driver.findById(trip.driverId);
      if (session) {
        vQuery.session(session);
        dQuery.session(session);
      }
      const [vehicle, driver] = await Promise.all([vQuery, dQuery]);
      if (!vehicle || !driver) throw new NotFoundError('Associated vehicle or driver not found');

      if ([VEHICLE_STATUS.MAINTENANCE, VEHICLE_STATUS.INACTIVE, VEHICLE_STATUS.RETIRED, VEHICLE_STATUS.ON_TRIP].includes(vehicle.status)) {
        throw new ConflictError(`Vehicle is currently ${vehicle.status} and cannot start a trip`);
      }

      const eligibility = await validateDriverEligibility(driver, {
        organizationId: trip.organizationId,
        branchId: trip.branchId,
        vehicleType: vehicle.vehicleType,
        checkTime: new Date(),
        session,
      });
      if (!eligibility.eligible) {
        throw new ConflictError(`Driver ineligible to start trip: ${eligibility.reasons.join('; ')}`);
      }

      // Verify valid non-cancelled assignment
      let assignment = null;
      if (trip.assignmentId) {
        const aQuery = Assignment.findById(trip.assignmentId);
        if (session) aQuery.session(session);
        assignment = await aQuery;
      } else {
        const aQuery = Assignment.findOne({
          organizationId: trip.organizationId,
          vehicleId: vehicle._id,
          driverId: driver._id,
          status: { $in: [ASSIGNMENT_STATUS.SCHEDULED, ASSIGNMENT_STATUS.ACTIVE] },
        }).sort({ startTime: 1 });
        if (session) aQuery.session(session);
        assignment = await aQuery;
      }

      if (!assignment || [ASSIGNMENT_STATUS.CANCELLED, ASSIGNMENT_STATUS.COMPLETED].includes(assignment.status)) {
        throw new ConflictError('Starting a trip requires a valid active or scheduled vehicle-driver assignment');
      }

      if (payload.startOdometer < vehicle.currentOdometer) {
        throw new BadRequestError(
          `Start odometer (${payload.startOdometer}) cannot be less than vehicle current odometer (${vehicle.currentOdometer})`
        );
      }

      const actualStartAt = payload.actualStartAt ? new Date(payload.actualStartAt) : new Date();

      trip.assignmentId = assignment._id;
      trip.status = TRIP_STATUS.IN_PROGRESS;
      trip.startOdometer = payload.startOdometer;
      trip.actualStartAt = actualStartAt;
      await trip.save({ session: session || undefined });

      assignment.status = ASSIGNMENT_STATUS.ACTIVE;
      assignment.tripId = trip._id;
      await assignment.save({ session: session || undefined });

      vehicle.status = VEHICLE_STATUS.ON_TRIP;
      vehicle.currentOdometer = payload.startOdometer;
      if (trip.origin?.lat != null && trip.origin?.lng != null) {
        vehicle.lastKnownLocation = {
          lat: trip.origin.lat,
          lng: trip.origin.lng,
          recordedAt: actualStartAt,
          source: 'TRIP_START',
        };
      }
      await vehicle.save({ session: session || undefined });

      const eventDoc = {
        organizationId: trip.organizationId,
        branchId: trip.branchId,
        tripId: trip._id,
        eventType: 'TRIP_STARTED',
        actorId: user.id,
        odometer: payload.startOdometer,
        location: trip.origin,
        notes: payload.notes || 'Trip departed origin',
        occurredAt: actualStartAt,
      };
      if (session) {
        await TripEvent.create([eventDoc], { session });
      } else {
        await TripEvent.create(eventDoc);
      }

      await recordAuditEvent({
        actor: user,
        organizationId: trip.organizationId,
        branchId: trip.branchId,
        action: 'TRIP_STARTED',
        resourceType: 'Trip',
        resourceId: trip._id,
        changes: {
          before: { status: TRIP_STATUS.SCHEDULED },
          after: { status: TRIP_STATUS.IN_PROGRESS, startOdometer: payload.startOdometer },
        },
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        session,
      });

      if (driver.userId && String(driver.userId) !== String(user.id)) {
        await createNotification({
          organizationId: trip.organizationId,
          branchId: trip.branchId,
          userId: driver.userId,
          type: 'TRIP_STATUS_CHANGED',
          title: 'Trip Started',
          message: `Trip ${trip.tripReference} is now IN_PROGRESS.`,
          resourceType: 'Trip',
          resourceId: trip._id,
          session,
        });
      }

      return trip.toObject();
    })
  );
}

export async function addTripEvent(user, id, payload, context) {
  const trip = await Trip.findById(toObjectId(id, 'tripId'));
  if (!trip) throw new NotFoundError('Trip not found');
  assertRecordScope(user, trip);

  if (user.role === ROLES.DRIVER && String(trip.driverId) !== String(user.driverId)) {
    throw new ForbiddenError('Drivers may only update their own assigned trips');
  }
  if (trip.status !== TRIP_STATUS.IN_PROGRESS) {
    throw new ConflictError('Checkpoints can only be logged on IN_PROGRESS trips');
  }

  if (payload.odometer !== null && payload.odometer !== undefined) {
    const vehicle = await Vehicle.findById(trip.vehicleId);
    if (vehicle && payload.odometer < vehicle.currentOdometer) {
      throw new BadRequestError('Checkpoint odometer cannot be less than current vehicle odometer');
    }
    if (vehicle) {
      vehicle.currentOdometer = payload.odometer;
      if (payload.location?.lat != null && payload.location?.lng != null) {
        vehicle.lastKnownLocation = {
          lat: payload.location.lat,
          lng: payload.location.lng,
          recordedAt: new Date(),
          source: 'TRIP_CHECKPOINT',
        };
      }
      await vehicle.save();
    }
  } else if (payload.location?.lat != null && payload.location?.lng != null) {
    await Vehicle.findByIdAndUpdate(trip.vehicleId, {
      $set: {
        lastKnownLocation: {
          lat: payload.location.lat,
          lng: payload.location.lng,
          recordedAt: new Date(),
          source: 'TRIP_CHECKPOINT',
        },
      },
    });
  }

  const event = await TripEvent.create({
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    tripId: trip._id,
    eventType: payload.eventType,
    actorId: user.id,
    odometer: payload.odometer ?? null,
    location: payload.location || {},
    notes: payload.notes || '',
  });

  await recordAuditEvent({
    actor: user,
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    action: 'TRIP_EVENT_RECORDED',
    resourceType: 'Trip',
    resourceId: trip._id,
    metadata: { eventType: payload.eventType, odometer: payload.odometer ?? null },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return event.toObject();
}

export async function completeTrip(user, id, payload, context) {
  const tripId = toObjectId(id, 'tripId');

  return withResourceLocks([`trip:${tripId}`], () =>
    withTransaction(async (session) => {
      const tripQuery = Trip.findById(tripId);
      if (session) tripQuery.session(session);
      const trip = await tripQuery;
      if (!trip) throw new NotFoundError('Trip not found');

      assertRecordScope(user, trip);

      if (user.role === ROLES.DRIVER && String(trip.driverId) !== String(user.driverId)) {
        throw new ForbiddenError('Drivers may only complete trips assigned to them');
      }

      if (trip.status !== TRIP_STATUS.IN_PROGRESS) {
        throw new ConflictError(`Trip in status ${trip.status} cannot be completed`);
      }

      if (payload.endOdometer < trip.startOdometer) {
        throw new BadRequestError(
          `Ending odometer (${payload.endOdometer}) cannot be less than starting odometer (${trip.startOdometer})`
        );
      }

      const org = await Organization.findById(trip.organizationId).lean();
      if (org?.settings?.requireTripCompletionNotes && (!payload.completionNotes || payload.completionNotes.trim().length < 2)) {
        throw new BadRequestError('Completion notes are required by organization policy');
      }

      const actualCompletionAt = payload.actualCompletionAt ? new Date(payload.actualCompletionAt) : new Date();
      if (trip.actualStartAt && actualCompletionAt < trip.actualStartAt) {
        throw new BadRequestError('Completion timestamp cannot precede trip start timestamp');
      }

      const actualDistanceKm = payload.endOdometer - trip.startOdometer;
      trip.endOdometer = payload.endOdometer;
      trip.actualDistanceKm = actualDistanceKm;
      trip.actualCompletionAt = actualCompletionAt;
      trip.completionNotes = payload.completionNotes;
      trip.status = TRIP_STATUS.COMPLETED;
      await trip.save({ session: session || undefined });

      if (trip.assignmentId) {
        await Assignment.findByIdAndUpdate(
          trip.assignmentId,
          { $set: { status: ASSIGNMENT_STATUS.COMPLETED } },
          { session: session || undefined }
        );
      }

      const vQuery = Vehicle.findById(trip.vehicleId);
      if (session) vQuery.session(session);
      const vehicle = await vQuery;
      if (vehicle) {
        vehicle.currentOdometer = Math.max(vehicle.currentOdometer, payload.endOdometer);
        const otherActiveAssignment = await Assignment.exists({
          vehicleId: vehicle._id,
          _id: { $ne: trip.assignmentId },
          status: ASSIGNMENT_STATUS.ACTIVE,
        });
        vehicle.status = otherActiveAssignment ? VEHICLE_STATUS.ASSIGNED : VEHICLE_STATUS.AVAILABLE;
        if (trip.destination?.lat != null && trip.destination?.lng != null) {
          vehicle.lastKnownLocation = {
            lat: trip.destination.lat,
            lng: trip.destination.lng,
            recordedAt: actualCompletionAt,
            source: 'TRIP_COMPLETION',
          };
        }
        await vehicle.save({ session: session || undefined });
      }

      const eventDoc = {
        organizationId: trip.organizationId,
        branchId: trip.branchId,
        tripId: trip._id,
        eventType: 'TRIP_COMPLETED',
        actorId: user.id,
        odometer: payload.endOdometer,
        location: trip.destination,
        notes: payload.completionNotes,
        occurredAt: actualCompletionAt,
      };
      if (session) {
        await TripEvent.create([eventDoc], { session });
      } else {
        await TripEvent.create(eventDoc);
      }

      await recordAuditEvent({
        actor: user,
        organizationId: trip.organizationId,
        branchId: trip.branchId,
        action: 'TRIP_COMPLETED',
        resourceType: 'Trip',
        resourceId: trip._id,
        changes: {
          before: { status: TRIP_STATUS.IN_PROGRESS },
          after: { status: TRIP_STATUS.COMPLETED, endOdometer: payload.endOdometer, actualDistanceKm },
        },
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        session,
      });

      return trip.toObject();
    })
  );
}

export async function cancelTrip(user, id, { reason }, context) {
  const trip = await Trip.findById(toObjectId(id, 'tripId'));
  if (!trip) throw new NotFoundError('Trip not found');
  assertRecordScope(user, trip);

  if ([TRIP_STATUS.COMPLETED, TRIP_STATUS.CANCELLED].includes(trip.status)) {
    throw new ConflictError(`Trip in status ${trip.status} cannot be cancelled`);
  }

  const previousStatus = trip.status;
  trip.status = TRIP_STATUS.CANCELLED;
  trip.cancellationReason = reason;
  await trip.save();

  if (previousStatus === TRIP_STATUS.IN_PROGRESS) {
    const vehicle = await Vehicle.findById(trip.vehicleId);
    if (vehicle && vehicle.status === VEHICLE_STATUS.ON_TRIP) {
      vehicle.status = VEHICLE_STATUS.AVAILABLE;
      await vehicle.save();
    }
  }

  await TripEvent.create({
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    tripId: trip._id,
    eventType: 'TRIP_CANCELLED',
    actorId: user.id,
    notes: reason,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    action: 'TRIP_CANCELLED',
    resourceType: 'Trip',
    resourceId: trip._id,
    changes: { before: { status: previousStatus }, after: { status: TRIP_STATUS.CANCELLED, reason } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return trip.toObject();
}

export async function adjustCompletedTrip(user, id, payload, context) {
  const trip = await Trip.findById(toObjectId(id, 'tripId'));
  if (!trip) throw new NotFoundError('Trip not found');
  assertRecordScope(user, trip);

  if (trip.status !== TRIP_STATUS.COMPLETED) {
    throw new BadRequestError('Auditable adjustments only apply to COMPLETED trips');
  }

  const previousEndOdometer = trip.endOdometer;
  const previousDistanceKm = trip.actualDistanceKm;
  const previousNotes = trip.completionNotes;

  let newEndOdometer = previousEndOdometer;
  let newDistanceKm = previousDistanceKm;

  if (payload.endOdometer !== undefined) {
    if (payload.endOdometer < trip.startOdometer) {
      throw new BadRequestError('Adjusted end odometer cannot be less than start odometer');
    }
    newEndOdometer = payload.endOdometer;
    newDistanceKm = payload.endOdometer - trip.startOdometer;
    trip.endOdometer = newEndOdometer;
    trip.actualDistanceKm = newDistanceKm;
  }

  if (payload.completionNotes !== undefined) {
    trip.completionNotes = payload.completionNotes;
  }

  trip.adjustments.push({
    adjustedBy: user.id,
    adjustedAt: new Date(),
    reason: payload.reason,
    previousEndOdometer,
    newEndOdometer,
    previousDistanceKm,
    newDistanceKm,
    previousNotes,
    newNotes: trip.completionNotes,
  });

  await trip.save();

  await TripEvent.create({
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    tripId: trip._id,
    eventType: 'TRIP_ADJUSTED',
    actorId: user.id,
    odometer: newEndOdometer,
    notes: payload.reason,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: trip.organizationId,
    branchId: trip.branchId,
    action: 'TRIP_ADJUSTED',
    resourceType: 'Trip',
    resourceId: trip._id,
    changes: {
      before: { endOdometer: previousEndOdometer, actualDistanceKm: previousDistanceKm },
      after: { endOdometer: newEndOdometer, actualDistanceKm: newDistanceKm, reason: payload.reason },
    },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return trip.toObject();
}
