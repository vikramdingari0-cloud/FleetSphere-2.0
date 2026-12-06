import { INCIDENT_STATUS, ROLES } from '@fleetsphere/shared/constants';
import { Incident } from './incident.model.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Driver } from '../drivers/driver.model.js';
import { User } from '../users/user.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { createNotification } from '../notifications/notification.service.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, resolveScope, toObjectId } from '../../utils/scope.js';

export async function listIncidents(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER) {
    filter.$or = [
      { reportedBy: toObjectId(user.id, 'userId') },
      ...(user.driverId ? [{ driverId: toObjectId(user.driverId, 'driverId') }] : []),
    ];
  }

  if (query.category) filter.category = query.category;
  if (query.severity) filter.severity = query.severity;
  if (query.status) filter.status = query.status;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    const clause = [{ title: rx }, { description: rx }, { 'location.address': rx }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: clause }];
      delete filter.$or;
    } else {
      filter.$or = clause;
    }
  }

  const { page, limit, skip, sort } = parsePagination(query, ['occurredAt', 'severity', 'status', 'createdAt'], 'occurredAt');
  const [items, total] = await Promise.all([
    Incident.find(filter)
      .populate('vehicleId', 'registrationNumber make model')
      .populate('driverId', 'firstName lastName employeeCode')
      .populate('branchId', 'name code')
      .populate('assignedInvestigatorId', 'firstName lastName email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getIncidentById(user, id) {
  const incident = await Incident.findById(toObjectId(id, 'incidentId'))
    .populate('vehicleId', 'registrationNumber make model')
    .populate('driverId', 'firstName lastName employeeCode')
    .populate('branchId', 'name code')
    .populate('assignedInvestigatorId', 'firstName lastName email')
    .lean();

  if (!incident) throw new NotFoundError('Incident not found');
  assertRecordScope(user, incident);

  if (
    user.role === ROLES.DRIVER &&
    String(incident.reportedBy) !== String(user.id) &&
    String(incident.driverId?._id || incident.driverId) !== String(user.driverId)
  ) {
    throw new ForbiddenError('Drivers may only view incidents they reported or are involved in');
  }

  return incident;
}

export async function createIncident(user, payload, context) {
  const scope = resolveScope(user, null, payload.branchId);
  if (!scope.organizationId) {
    throw new BadRequestError('Organization scope is required');
  }

  let branchId = scope.branchId || (payload.branchId ? toObjectId(payload.branchId, 'branchId') : null);
  let vehicleId = null;
  let driverId = payload.driverId ? toObjectId(payload.driverId, 'driverId') : null;

  if (payload.vehicleId) {
    const vehicle = await Vehicle.findById(toObjectId(payload.vehicleId, 'vehicleId'));
    if (!vehicle) throw new NotFoundError('Referenced vehicle not found');
    assertRecordScope(user, vehicle);
    vehicleId = vehicle._id;
    branchId = branchId || vehicle.branchId;
  }

  if (user.role === ROLES.DRIVER) {
    driverId = user.driverId ? toObjectId(user.driverId, 'driverId') : driverId;
    if (!branchId && user.branchId) branchId = toObjectId(user.branchId, 'branchId');
  } else if (driverId) {
    const driver = await Driver.findById(driverId);
    if (!driver) throw new NotFoundError('Referenced driver not found');
    assertRecordScope(user, driver);
    branchId = branchId || driver.branchId;
  }

  if (!branchId) {
    throw new BadRequestError('branchId is required when reporting an incident');
  }

  const incident = await Incident.create({
    organizationId: scope.organizationId,
    branchId,
    vehicleId,
    driverId,
    tripId: payload.tripId ? toObjectId(payload.tripId, 'tripId') : null,
    category: payload.category,
    severity: payload.severity || 'MEDIUM',
    title: payload.title,
    description: payload.description,
    occurredAt: payload.occurredAt,
    location: payload.location || {},
    documentIds: (payload.documentIds || []).map((id) => toObjectId(id, 'documentId')),
    reportedBy: user.id,
  });

  // Notify Fleet & Branch Managers
  const managers = await User.find({
    organizationId: incident.organizationId,
    isActive: true,
    $or: [
      { role: ROLES.FLEET_MANAGER },
      { role: ROLES.BRANCH_MANAGER, branchId: incident.branchId },
    ],
  })
    .select('_id')
    .lean();

  await Promise.all(
    managers
      .filter((m) => String(m._id) !== String(user.id))
      .map((m) =>
        createNotification({
          organizationId: incident.organizationId,
          branchId: incident.branchId,
          userId: m._id,
          type: 'INCIDENT_REPORTED',
          title: `${incident.severity} Incident Reported`,
          message: `${incident.title} (${incident.category}) was reported.`,
          resourceType: 'Incident',
          resourceId: incident._id,
        })
      )
  );

  await recordAuditEvent({
    actor: user,
    organizationId: incident.organizationId,
    branchId: incident.branchId,
    action: 'INCIDENT_REPORTED',
    resourceType: 'Incident',
    resourceId: incident._id,
    changes: { after: { category: incident.category, severity: incident.severity, title: incident.title } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return incident.toObject();
}

export async function updateIncident(user, id, payload, context) {
  const incident = await Incident.findById(toObjectId(id, 'incidentId'));
  if (!incident) throw new NotFoundError('Incident not found');
  assertRecordScope(user, incident);

  if (
    (payload.status === INCIDENT_STATUS.RESOLVED || payload.status === INCIDENT_STATUS.CLOSED) &&
    !payload.resolutionNotes &&
    !incident.resolutionNotes
  ) {
    throw new BadRequestError('Resolution notes are required when resolving or closing an incident');
  }

  const before = { status: incident.status, severity: incident.severity };
  if (payload.status !== undefined) incident.status = payload.status;
  if (payload.severity !== undefined) incident.severity = payload.severity;
  if (payload.assignedInvestigatorId !== undefined) {
    incident.assignedInvestigatorId = payload.assignedInvestigatorId
      ? toObjectId(payload.assignedInvestigatorId, 'assignedInvestigatorId')
      : null;
  }
  if (payload.resolutionNotes !== undefined) incident.resolutionNotes = payload.resolutionNotes;
  if (payload.status === INCIDENT_STATUS.RESOLVED || payload.status === INCIDENT_STATUS.CLOSED) {
    incident.resolvedAt = incident.resolvedAt || new Date();
  }

  await incident.save();

  await recordAuditEvent({
    actor: user,
    organizationId: incident.organizationId,
    branchId: incident.branchId,
    action: 'INCIDENT_UPDATED',
    resourceType: 'Incident',
    resourceId: incident._id,
    changes: { before, after: { status: incident.status, severity: incident.severity } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return incident.toObject();
}
