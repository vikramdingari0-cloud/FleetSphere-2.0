import { ROLES } from '@fleetsphere/shared/constants';
import { FuelRecord } from './fuel.model.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Assignment } from '../assignments/assignment.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, toObjectId } from '../../utils/scope.js';

export async function listFuelRecords(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER) {
    if (!user.driverId) return { items: [], meta: { page: 1, limit: 20, total: 0 } };
    filter.driverId = toObjectId(user.driverId, 'driverId');
  }

  if (query.vehicleId) filter.vehicleId = toObjectId(query.vehicleId, 'vehicleId');
  if (query.driverId && user.role !== ROLES.DRIVER) filter.driverId = toObjectId(query.driverId, 'driverId');
  if (query.from || query.to) {
    filter.fueledAt = {};
    if (query.from) filter.fueledAt.$gte = new Date(query.from);
    if (query.to) filter.fueledAt.$lte = new Date(query.to);
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ stationName: rx }, { notes: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(query, ['fueledAt', 'odometer', 'cost', 'quantityLitres', 'createdAt'], 'fueledAt');
  const [items, total] = await Promise.all([
    FuelRecord.find(filter)
      .populate('vehicleId', 'registrationNumber make model fuelType')
      .populate('driverId', 'firstName lastName employeeCode')
      .populate('branchId', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    FuelRecord.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function createFuelRecord(user, payload, context) {
  const vehicle = await Vehicle.findById(toObjectId(payload.vehicleId, 'vehicleId'));
  if (!vehicle) throw new NotFoundError('Vehicle not found');
  assertRecordScope(user, vehicle);

  let driverId = payload.driverId ? toObjectId(payload.driverId, 'driverId') : null;
  if (user.role === ROLES.DRIVER) {
    if (!user.driverId) throw new ForbiddenError('Driver profile not linked to account');
    const recentCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const assigned = await Assignment.exists({
      vehicleId: vehicle._id,
      driverId: toObjectId(user.driverId, 'driverId'),
      $or: [
        { status: { $in: ['ACTIVE', 'SCHEDULED'] } },
        { status: 'COMPLETED', endTime: { $gte: recentCutoff } },
      ],
    });
    if (!assigned) {
      throw new ForbiddenError('Drivers may only submit fuel logs for currently assigned vehicles');
    }
    driverId = toObjectId(user.driverId, 'driverId');
  }

  const fueledAt = new Date(payload.fueledAt);

  // Duplicate submission detection: same vehicle, same odometer, same quantity within +/- 10 minutes
  const tenMinutesMs = 10 * 60 * 1000;
  const duplicate = await FuelRecord.findOne({
    vehicleId: vehicle._id,
    odometer: payload.odometer,
    quantityLitres: payload.quantityLitres,
    fueledAt: {
      $gte: new Date(fueledAt.getTime() - tenMinutesMs),
      $lte: new Date(fueledAt.getTime() + tenMinutesMs),
    },
  }).lean();

  if (duplicate) {
    throw new ConflictError('Duplicate fuel submission detected for this vehicle, odometer, and timestamp');
  }

  // Validate odometer chronology against adjacent records
  const [priorRecord, nextRecord] = await Promise.all([
    FuelRecord.findOne({ vehicleId: vehicle._id, fueledAt: { $lt: fueledAt } }).sort({ fueledAt: -1 }).lean(),
    FuelRecord.findOne({ vehicleId: vehicle._id, fueledAt: { $gt: fueledAt } }).sort({ fueledAt: 1 }).lean(),
  ]);

  if (priorRecord && payload.odometer < priorRecord.odometer) {
    throw new BadRequestError(
      `Odometer (${payload.odometer}) cannot be lower than prior fuel record odometer (${priorRecord.odometer})`
    );
  }
  if (nextRecord && payload.odometer > nextRecord.odometer) {
    throw new BadRequestError(
      `Odometer (${payload.odometer}) cannot exceed subsequent fuel record odometer (${nextRecord.odometer})`
    );
  }

  const created = await FuelRecord.create({
    organizationId: vehicle.organizationId,
    branchId: vehicle.branchId,
    vehicleId: vehicle._id,
    driverId,
    tripId: payload.tripId ? toObjectId(payload.tripId, 'tripId') : null,
    fuelType: payload.fuelType || vehicle.fuelType,
    quantityLitres: payload.quantityLitres,
    cost: payload.cost,
    currency: payload.currency || 'USD',
    fueledAt,
    odometer: payload.odometer,
    stationName: payload.stationName,
    isFullTank: payload.isFullTank ?? true,
    receiptDocumentId: payload.receiptDocumentId ? toObjectId(payload.receiptDocumentId, 'receiptDocumentId') : null,
    notes: payload.notes || '',
    submittedBy: user.id,
  });

  if (payload.odometer > vehicle.currentOdometer) {
    vehicle.currentOdometer = payload.odometer;
    await vehicle.save();
  }

  await recordAuditEvent({
    actor: user,
    organizationId: created.organizationId,
    branchId: created.branchId,
    action: 'FUEL_RECORD_CREATED',
    resourceType: 'FuelRecord',
    resourceId: created._id,
    changes: {
      after: {
        vehicleId: String(vehicle._id),
        quantityLitres: created.quantityLitres,
        cost: created.cost,
        odometer: created.odometer,
      },
    },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return created.toObject();
}

/**
 * Calculates fuel efficiency strictly from valid chronological full-tank/interval records:
 * Fuel Efficiency (km/L) = Valid Distance (lastOdometer - firstOdometer) / Valid Fuel Consumed (sum of refills after initial baseline).
 */
export async function getVehicleFuelEfficiency(user, vehicleId) {
  const vehicle = await Vehicle.findById(toObjectId(vehicleId, 'vehicleId')).lean();
  if (!vehicle) throw new NotFoundError('Vehicle not found');
  assertRecordScope(user, vehicle);

  const records = await FuelRecord.find({ vehicleId: vehicle._id })
    .sort({ fueledAt: 1, odometer: 1 })
    .lean();

  if (records.length < 2) {
    return {
      vehicleId: String(vehicle._id),
      registrationNumber: vehicle.registrationNumber,
      recordCount: records.length,
      dataSufficient: false,
      efficiencyKmPerLitre: null,
      validDistanceKm: null,
      validFuelLitres: null,
      methodology: 'Fuel Efficiency = Valid Distance / Valid Fuel Consumption across >=2 chronological fuel intervals',
      reason: 'Minimum two chronological fuel records required to establish a valid distance interval',
    };
  }

  let validDistanceKm = 0;
  let validFuelLitres = 0;
  let totalCost = 0;

  for (let i = 1; i < records.length; i += 1) {
    const prev = records[i - 1];
    const curr = records[i];
    const intervalDistance = curr.odometer - prev.odometer;
    if (intervalDistance > 0 && curr.quantityLitres > 0) {
      validDistanceKm += intervalDistance;
      validFuelLitres += curr.quantityLitres;
      totalCost += curr.cost;
    }
  }

  if (validDistanceKm <= 0 || validFuelLitres <= 0) {
    return {
      vehicleId: String(vehicle._id),
      registrationNumber: vehicle.registrationNumber,
      recordCount: records.length,
      dataSufficient: false,
      efficiencyKmPerLitre: null,
      validDistanceKm: 0,
      validFuelLitres: 0,
      methodology: 'Fuel Efficiency = Valid Distance / Valid Fuel Consumption across >=2 chronological fuel intervals',
      reason: 'Recorded fuel entries do not reflect positive odometer progression between refills',
    };
  }

  const efficiencyKmPerLitre = Math.round((validDistanceKm / validFuelLitres) * 100) / 100;

  return {
    vehicleId: String(vehicle._id),
    registrationNumber: vehicle.registrationNumber,
    recordCount: records.length,
    dataSufficient: true,
    efficiencyKmPerLitre,
    validDistanceKm: Math.round(validDistanceKm * 100) / 100,
    validFuelLitres: Math.round(validFuelLitres * 100) / 100,
    totalIntervalCost: Math.round(totalCost * 100) / 100,
    methodology: 'Fuel Efficiency = Valid Distance (sum of positive odometer intervals) / Valid Fuel Consumption (refill litres over those intervals)',
  };
}
