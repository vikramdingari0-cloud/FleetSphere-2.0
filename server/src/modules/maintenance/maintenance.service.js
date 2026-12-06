import { MAINTENANCE_STATUS, VEHICLE_STATUS } from '@fleetsphere/shared/constants';
import { MaintenanceRecord } from './maintenance.model.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Trip } from '../trips/trip.model.js';
import { Assignment } from '../assignments/assignment.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, toObjectId } from '../../utils/scope.js';

export async function listMaintenanceRecords(user, query = {}) {
  const filter = buildScopeFilter(user, query);
  if (query.vehicleId) filter.vehicleId = toObjectId(query.vehicleId, 'vehicleId');
  if (query.maintenanceType) filter.maintenanceType = query.maintenanceType;
  if (query.status) filter.status = query.status;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: rx }, { vendorName: rx }, { description: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(
    query,
    ['scheduledDate', 'cost', 'status', 'createdAt'],
    'scheduledDate'
  );
  const [items, total] = await Promise.all([
    MaintenanceRecord.find(filter)
      .populate('vehicleId', 'registrationNumber make model currentOdometer status')
      .populate('branchId', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    MaintenanceRecord.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function createMaintenanceRecord(user, payload, context) {
  const vehicle = await Vehicle.findById(toObjectId(payload.vehicleId, 'vehicleId'));
  if (!vehicle) throw new NotFoundError('Vehicle not found');
  assertRecordScope(user, vehicle);

  if (vehicle.status === VEHICLE_STATUS.RETIRED) {
    throw new ConflictError('Cannot schedule maintenance for a RETIRED vehicle');
  }

  if (payload.startImmediately) {
    const activeTrip = await Trip.exists({ vehicleId: vehicle._id, status: 'IN_PROGRESS' });
    if (activeTrip || vehicle.status === VEHICLE_STATUS.ON_TRIP) {
      throw new ConflictError('Cannot start maintenance immediately while vehicle is ON_TRIP');
    }
  }

  const initialStatus = payload.startImmediately
    ? MAINTENANCE_STATUS.IN_PROGRESS
    : MAINTENANCE_STATUS.SCHEDULED;

  const record = await MaintenanceRecord.create({
    organizationId: vehicle.organizationId,
    branchId: vehicle.branchId,
    vehicleId: vehicle._id,
    maintenanceType: payload.maintenanceType,
    title: payload.title,
    description: payload.description || '',
    scheduledDate: payload.scheduledDate,
    startedAt: payload.startImmediately ? new Date() : null,
    odometerAtService: payload.odometerAtService ?? vehicle.currentOdometer,
    nextDueOdometer: payload.nextDueOdometer ?? null,
    nextDueDate: payload.nextDueDate ?? null,
    cost: payload.cost || 0,
    vendorName: payload.vendorName || '',
    status: initialStatus,
    createdBy: user.id,
  });

  if (payload.startImmediately) {
    vehicle.status = VEHICLE_STATUS.MAINTENANCE;
    await vehicle.save();
  }

  await recordAuditEvent({
    actor: user,
    organizationId: record.organizationId,
    branchId: record.branchId,
    action: 'MAINTENANCE_CREATED',
    resourceType: 'MaintenanceRecord',
    resourceId: record._id,
    changes: { after: { title: record.title, maintenanceType: record.maintenanceType, status: record.status } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return record.toObject();
}

export async function startMaintenance(user, id, payload, context) {
  const record = await MaintenanceRecord.findById(toObjectId(id, 'maintenanceId'));
  if (!record) throw new NotFoundError('Maintenance record not found');
  assertRecordScope(user, record);

  if (record.status !== MAINTENANCE_STATUS.SCHEDULED) {
    throw new ConflictError(`Maintenance in status ${record.status} cannot be started`);
  }

  const vehicle = await Vehicle.findById(record.vehicleId);
  if (!vehicle) throw new NotFoundError('Vehicle not found');

  const activeTrip = await Trip.exists({ vehicleId: vehicle._id, status: 'IN_PROGRESS' });
  if (activeTrip || vehicle.status === VEHICLE_STATUS.ON_TRIP) {
    throw new ConflictError('Cannot start maintenance while vehicle has an IN_PROGRESS trip');
  }

  if (payload.odometerAtService !== undefined) {
    if (payload.odometerAtService < vehicle.currentOdometer) {
      throw new BadRequestError('Service odometer cannot be less than current vehicle odometer');
    }
    record.odometerAtService = payload.odometerAtService;
    vehicle.currentOdometer = payload.odometerAtService;
  }

  record.status = MAINTENANCE_STATUS.IN_PROGRESS;
  record.startedAt = new Date();
  await record.save();

  vehicle.status = VEHICLE_STATUS.MAINTENANCE;
  await vehicle.save();

  await recordAuditEvent({
    actor: user,
    organizationId: record.organizationId,
    branchId: record.branchId,
    action: 'MAINTENANCE_STARTED',
    resourceType: 'MaintenanceRecord',
    resourceId: record._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return record.toObject();
}

export async function completeMaintenance(user, id, payload, context) {
  const record = await MaintenanceRecord.findById(toObjectId(id, 'maintenanceId'));
  if (!record) throw new NotFoundError('Maintenance record not found');
  assertRecordScope(user, record);

  if (![MAINTENANCE_STATUS.SCHEDULED, MAINTENANCE_STATUS.IN_PROGRESS].includes(record.status)) {
    throw new ConflictError(`Maintenance in status ${record.status} cannot be completed`);
  }

  const vehicle = await Vehicle.findById(record.vehicleId);
  if (!vehicle) throw new NotFoundError('Vehicle not found');

  if (payload.odometerAtService < vehicle.currentOdometer) {
    throw new BadRequestError(
      `Completion odometer (${payload.odometerAtService}) cannot be less than vehicle odometer (${vehicle.currentOdometer})`
    );
  }

  const completedAt = new Date();
  const startRef = record.startedAt || record.scheduledDate;
  const downtimeHours = Math.max(0, Math.round(((completedAt - new Date(startRef)) / 3_600_000) * 100) / 100);

  record.status = MAINTENANCE_STATUS.COMPLETED;
  record.startedAt = record.startedAt || startRef;
  record.completedAt = completedAt;
  record.odometerAtService = payload.odometerAtService;
  record.cost = payload.cost;
  record.repairNotes = payload.repairNotes;
  record.partsReplaced = payload.partsReplaced || [];
  if (payload.vendorName !== undefined) record.vendorName = payload.vendorName;
  if (payload.nextDueOdometer !== undefined) record.nextDueOdometer = payload.nextDueOdometer;
  if (payload.nextDueDate !== undefined) record.nextDueDate = payload.nextDueDate;
  record.downtimeHours = downtimeHours;
  await record.save();

  // Recalculate vehicle eligibility
  vehicle.currentOdometer = Math.max(vehicle.currentOdometer, payload.odometerAtService);
  if (payload.nextDueOdometer !== undefined) vehicle.nextServiceOdometer = payload.nextDueOdometer;
  if (payload.nextDueDate !== undefined) vehicle.nextServiceDate = payload.nextDueDate;

  const otherInProgressMaint = await MaintenanceRecord.exists({
    vehicleId: vehicle._id,
    _id: { $ne: record._id },
    status: MAINTENANCE_STATUS.IN_PROGRESS,
  });

  if (!otherInProgressMaint && vehicle.status === VEHICLE_STATUS.MAINTENANCE) {
    const hasActiveAssignment = await Assignment.exists({
      vehicleId: vehicle._id,
      status: 'ACTIVE',
      endTime: { $gt: new Date() },
    });
    vehicle.status = hasActiveAssignment ? VEHICLE_STATUS.ASSIGNED : VEHICLE_STATUS.AVAILABLE;
  }
  await vehicle.save();

  await recordAuditEvent({
    actor: user,
    organizationId: record.organizationId,
    branchId: record.branchId,
    action: 'MAINTENANCE_COMPLETED',
    resourceType: 'MaintenanceRecord',
    resourceId: record._id,
    changes: {
      after: {
        status: record.status,
        cost: record.cost,
        downtimeHours,
        vehicleStatus: vehicle.status,
      },
    },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return record.toObject();
}

export async function getMaintenanceReminders(user, query = {}) {
  const filter = buildScopeFilter(user, query);
  filter.status = { $nin: [VEHICLE_STATUS.RETIRED, VEHICLE_STATUS.INACTIVE] };

  const now = new Date();
  const soonDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const odometerThreshold = 1000;

  const vehicles = await Vehicle.find({
    ...filter,
    $or: [
      { nextServiceDate: { $lte: soonDate } },
      { nextServiceOdometer: { $ne: null } },
      { insuranceExpiry: { $lte: soonDate } },
      { registrationExpiry: { $lte: soonDate } },
    ],
  })
    .populate('branchId', 'name code')
    .lean();

  const reminders = [];
  for (const v of vehicles) {
    if (v.nextServiceDate && new Date(v.nextServiceDate) <= soonDate) {
      reminders.push({
        type: 'DATE_SERVICE',
        overdue: new Date(v.nextServiceDate) < now,
        vehicleId: String(v._id),
        registrationNumber: v.registrationNumber,
        branchName: v.branchId?.name || null,
        dueDate: v.nextServiceDate,
        message: `Scheduled service ${new Date(v.nextServiceDate) < now ? 'overdue' : 'due soon'}`,
      });
    }
    if (v.nextServiceOdometer && v.nextServiceOdometer - v.currentOdometer <= odometerThreshold) {
      reminders.push({
        type: 'ODOMETER_SERVICE',
        overdue: v.currentOdometer >= v.nextServiceOdometer,
        vehicleId: String(v._id),
        registrationNumber: v.registrationNumber,
        branchName: v.branchId?.name || null,
        currentOdometer: v.currentOdometer,
        nextServiceOdometer: v.nextServiceOdometer,
        message: `Service odometer threshold (${v.nextServiceOdometer} km) ${
          v.currentOdometer >= v.nextServiceOdometer ? 'exceeded' : 'approaching'
        }`,
      });
    }
    if (v.insuranceExpiry && new Date(v.insuranceExpiry) <= soonDate) {
      reminders.push({
        type: 'INSURANCE_EXPIRY',
        overdue: new Date(v.insuranceExpiry) < now,
        vehicleId: String(v._id),
        registrationNumber: v.registrationNumber,
        dueDate: v.insuranceExpiry,
        message: `Insurance ${new Date(v.insuranceExpiry) < now ? 'expired' : 'expiring soon'}`,
      });
    }
  }

  return reminders;
}
