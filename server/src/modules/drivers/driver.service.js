import {
  EMPLOYMENT_STATUS,
  ROLES,
  VEHICLE_REQUIRED_LICENSES,
} from '@fleetsphere/shared/constants';
import { Driver } from './driver.model.js';
import { Branch } from '../branches/branch.model.js';
import { User } from '../users/user.model.js';
import { Assignment } from '../assignments/assignment.model.js';
import { Trip } from '../trips/trip.model.js';
import { Incident } from '../incidents/incident.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, resolveScope, toObjectId } from '../../utils/scope.js';

/**
 * Validates all driver eligibility rules before assignment or trip dispatch.
 */
export async function validateDriverEligibility(driver, { organizationId, branchId, vehicleType, checkTime = new Date(), session = null }) {
  const reasons = [];

  if (String(driver.organizationId) !== String(organizationId)) {
    reasons.push('Driver does not belong to the target organization');
  }
  if (branchId && String(driver.branchId) !== String(branchId)) {
    reasons.push('Driver belongs to a different branch');
  }
  if (driver.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
    reasons.push(`Driver employment status is ${driver.employmentStatus} (must be ACTIVE)`);
  }
  if (!driver.licenseExpiry || new Date(driver.licenseExpiry) <= new Date(checkTime)) {
    reasons.push('Driver license is expired');
  }
  if (vehicleType) {
    const allowedClasses = VEHICLE_REQUIRED_LICENSES[vehicleType] || [];
    const hasClass = (driver.licenseClasses || []).some((cls) => allowedClasses.includes(cls));
    if (!hasClass) {
      reasons.push(`Driver license classes (${(driver.licenseClasses || []).join(', ')}) do not qualify for ${vehicleType}`);
    }
  }
  if (driver.userId) {
    const query = User.findById(driver.userId).select('isActive');
    if (session) query.session(session);
    const linkedUser = await query;
    if (!linkedUser || !linkedUser.isActive) {
      reasons.push('Driver user login account is inactive or missing');
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}

export async function listDrivers(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER) {
    filter.$or = [{ userId: user.id }, ...(user.driverId ? [{ _id: toObjectId(user.driverId, 'driverId') }] : [])];
  }

  if (query.employmentStatus) filter.employmentStatus = query.employmentStatus;
  if (query.licenseClass) filter.licenseClasses = query.licenseClass;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    const searchClause = [{ firstName: rx }, { lastName: rx }, { employeeCode: rx }, { licenseNumber: rx }, { email: rx }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
      delete filter.$or;
    } else {
      filter.$or = searchClause;
    }
  }

  const { page, limit, skip, sort } = parsePagination(
    query,
    ['firstName', 'lastName', 'employeeCode', 'licenseExpiry', 'employmentStatus', 'createdAt'],
    'createdAt'
  );

  const [items, total] = await Promise.all([
    Driver.find(filter).populate('branchId', 'name code').sort(sort).skip(skip).limit(limit).lean(),
    Driver.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getDriverById(user, id) {
  const driver = await Driver.findById(toObjectId(id, 'driverId'))
    .populate('branchId', 'name code city')
    .populate('organizationId', 'name code')
    .lean();
  if (!driver) throw new NotFoundError('Driver not found');

  assertRecordScope(user, driver);

  if (user.role === ROLES.DRIVER) {
    const isSelf = String(driver.userId) === String(user.id) || (user.driverId && String(driver._id) === String(user.driverId));
    if (!isSelf) {
      throw new ForbiddenError('Drivers may only view their own profile');
    }
  }

  return driver;
}

export async function getDriverHistory(user, id) {
  const driver = await getDriverById(user, id);
  const [assignments, trips, incidents, eligibility] = await Promise.all([
    Assignment.find({ driverId: driver._id })
      .populate('vehicleId', 'registrationNumber make model vehicleType')
      .sort({ startTime: -1 })
      .limit(20)
      .lean(),
    Trip.find({ driverId: driver._id })
      .populate('vehicleId', 'registrationNumber make model')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    Incident.find({ driverId: driver._id }).sort({ occurredAt: -1 }).limit(20).lean(),
    validateDriverEligibility(driver, { organizationId: driver.organizationId?._id || driver.organizationId }),
  ]);

  return { driver, eligibility, assignments, trips, incidents };
}

export async function createDriver(user, payload, context) {
  const scope = resolveScope(user, payload.organizationId, payload.branchId);
  if (!scope.organizationId) {
    throw new BadRequestError('organizationId is required');
  }
  const branchId = scope.branchId || toObjectId(payload.branchId, 'branchId');
  const branch = await Branch.findOne({ _id: branchId, organizationId: scope.organizationId, isActive: true });
  if (!branch) {
    throw new BadRequestError('Specified branch does not exist or is inactive in this organization');
  }

  let linkedUser = null;
  if (payload.userId) {
    linkedUser = await User.findOne({
      _id: toObjectId(payload.userId, 'userId'),
      organizationId: branch.organizationId,
      role: ROLES.DRIVER,
    });
    if (!linkedUser) {
      throw new BadRequestError('Linked user must exist in the same organization with DRIVER role');
    }
  }

  const driver = await Driver.create({
    ...payload,
    organizationId: branch.organizationId,
    branchId: branch._id,
    userId: linkedUser ? linkedUser._id : null,
    createdBy: user.id,
  });

  if (linkedUser) {
    linkedUser.driverId = driver._id;
    linkedUser.branchId = branch._id;
    await linkedUser.save();
  }

  await recordAuditEvent({
    actor: user,
    organizationId: driver.organizationId,
    branchId: driver.branchId,
    action: 'DRIVER_CREATED',
    resourceType: 'Driver',
    resourceId: driver._id,
    changes: { after: { employeeCode: driver.employeeCode, licenseNumber: driver.licenseNumber } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return driver.toObject();
}

export async function updateDriver(user, id, payload, context) {
  const driver = await Driver.findById(toObjectId(id, 'driverId'));
  if (!driver) throw new NotFoundError('Driver not found');

  assertRecordScope(user, driver);

  if (payload.employmentStatus && payload.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
    const activeTrip = await Trip.exists({
      driverId: driver._id,
      status: 'IN_PROGRESS',
    });
    if (activeTrip) {
      throw new ConflictError('Cannot suspend or change employment status while driver has an IN_PROGRESS trip');
    }
  }

  const before = {
    branchId: driver.branchId,
    employmentStatus: driver.employmentStatus,
    licenseExpiry: driver.licenseExpiry,
    licenseClasses: driver.licenseClasses,
  };

  Object.assign(driver, payload);
  await driver.save();

  await recordAuditEvent({
    actor: user,
    organizationId: driver.organizationId,
    branchId: driver.branchId,
    action: 'DRIVER_UPDATED',
    resourceType: 'Driver',
    resourceId: driver._id,
    changes: {
      before,
      after: {
        branchId: driver.branchId,
        employmentStatus: driver.employmentStatus,
        licenseExpiry: driver.licenseExpiry,
        licenseClasses: driver.licenseClasses,
      },
    },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return driver.toObject();
}
