import { ROLES } from '@fleetsphere/shared/constants';
import { Organization } from './organization.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { toObjectId } from '../../utils/scope.js';

export async function listOrganizations(user, query = {}) {
  const filter = {};
  if (user.role !== ROLES.SUPER_ADMIN) {
    filter._id = toObjectId(user.organizationId, 'organizationId');
  }
  if (typeof query.isActive === 'boolean') {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: rx }, { code: rx }, { contactEmail: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(query, ['name', 'code', 'createdAt'], 'createdAt');
  const [items, total] = await Promise.all([
    Organization.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Organization.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getOrganizationById(user, id) {
  const orgId = toObjectId(id, 'organizationId');
  if (user.role !== ROLES.SUPER_ADMIN && String(user.organizationId) !== String(orgId)) {
    throw new ForbiddenError('Access denied: organization belongs to another tenant');
  }
  const org = await Organization.findById(orgId).lean();
  if (!org) throw new NotFoundError('Organization not found');
  return org;
}

export async function createOrganization(user, payload, context) {
  if (user.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Only platform administrators can create organizations');
  }
  const org = await Organization.create({
    ...payload,
    createdBy: user.id,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: org._id,
    action: 'ORGANIZATION_CREATED',
    resourceType: 'Organization',
    resourceId: org._id,
    changes: { after: { name: org.name, code: org.code } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return org.toObject();
}

export async function updateOrganization(user, id, payload, context) {
  const orgId = toObjectId(id, 'organizationId');
  if (user.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Only platform administrators can update organizations');
  }

  const org = await Organization.findById(orgId);
  if (!org) throw new NotFoundError('Organization not found');

  const before = { name: org.name, isActive: org.isActive, settings: org.settings };
  if (payload.settings) {
    org.settings = { ...org.settings?.toObject?.(), ...payload.settings };
    delete payload.settings;
  }
  Object.assign(org, payload);
  await org.save();

  await recordAuditEvent({
    actor: user,
    organizationId: org._id,
    action: 'ORGANIZATION_UPDATED',
    resourceType: 'Organization',
    resourceId: org._id,
    changes: { before, after: { name: org.name, isActive: org.isActive, settings: org.settings } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return org.toObject();
}
