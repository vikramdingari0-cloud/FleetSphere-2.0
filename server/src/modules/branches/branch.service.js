import { ROLES } from '@fleetsphere/shared/constants';
import { Branch } from './branch.model.js';
import { Organization } from '../organizations/organization.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, resolveScope, toObjectId } from '../../utils/scope.js';

export async function listBranches(user, query = {}) {
  const filter = {};
  const scope = resolveScope(user, query.organizationId, query.branchId);
  if (scope.organizationId) {
    filter.organizationId = toObjectId(scope.organizationId, 'organizationId');
  }
  if (scope.branchId) {
    filter._id = toObjectId(scope.branchId, 'branchId');
  }
  if (typeof query.isActive === 'boolean') {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: rx }, { code: rx }, { city: rx }, { state: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(query, ['name', 'code', 'city', 'createdAt'], 'createdAt');
  const [items, total] = await Promise.all([
    Branch.find(filter).populate('organizationId', 'name code').sort(sort).skip(skip).limit(limit).lean(),
    Branch.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getBranchById(user, id) {
  const branch = await Branch.findById(toObjectId(id, 'branchId'))
    .populate('organizationId', 'name code')
    .lean();
  if (!branch) throw new NotFoundError('Branch not found');

  const orgId = branch.organizationId?._id || branch.organizationId;
  if (user.role !== ROLES.SUPER_ADMIN && String(user.organizationId) !== String(orgId)) {
    throw new ForbiddenError('Access denied: branch belongs to another organization');
  }
  if ((user.role === ROLES.BRANCH_MANAGER || user.role === ROLES.DRIVER) && String(user.branchId) !== String(branch._id)) {
    throw new ForbiddenError('Access denied: branch outside your assigned scope');
  }
  return branch;
}

export async function createBranch(user, payload, context) {
  const scope = resolveScope(user, payload.organizationId);
  const organizationId = scope.organizationId;
  if (!organizationId) {
    throw new BadRequestError('organizationId is required when creating a branch');
  }

  const org = await Organization.findById(organizationId);
  if (!org || !org.isActive) {
    throw new BadRequestError('Target organization is missing or inactive');
  }

  const branch = await Branch.create({
    ...payload,
    organizationId: org._id,
    managerId: payload.managerId ? toObjectId(payload.managerId, 'managerId') : null,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: org._id,
    branchId: branch._id,
    action: 'BRANCH_CREATED',
    resourceType: 'Branch',
    resourceId: branch._id,
    changes: { after: { name: branch.name, code: branch.code } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return branch.toObject();
}

export async function updateBranch(user, id, payload, context) {
  const branch = await Branch.findById(toObjectId(id, 'branchId'));
  if (!branch) throw new NotFoundError('Branch not found');

  assertRecordScope(user, { organizationId: branch.organizationId, branchId: branch._id });

  if (user.role === ROLES.BRANCH_MANAGER && String(user.branchId) !== String(branch._id)) {
    throw new ForbiddenError('Cannot edit another branch');
  }

  const before = { name: branch.name, isActive: branch.isActive, city: branch.city };
  if (payload.managerId !== undefined) {
    branch.managerId = payload.managerId ? toObjectId(payload.managerId, 'managerId') : null;
    delete payload.managerId;
  }
  Object.assign(branch, payload);
  await branch.save();

  await recordAuditEvent({
    actor: user,
    organizationId: branch.organizationId,
    branchId: branch._id,
    action: 'BRANCH_UPDATED',
    resourceType: 'Branch',
    resourceId: branch._id,
    changes: { before, after: { name: branch.name, isActive: branch.isActive, city: branch.city } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return branch.toObject();
}
