import mongoose from 'mongoose';
import { ROLES } from '@fleetsphere/shared/constants';
import { BadRequestError, ForbiddenError } from './errors.js';

export function toObjectId(id, label = 'ID') {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new BadRequestError(`Invalid ${label}`);
  }
  return new mongoose.Types.ObjectId(id);
}

/**
 * Resolves authoritative organization and branch scope from the authenticated server identity.
 * Never trusts client-supplied tenant or branch IDs over server-side identity.
 */
export function resolveScope(user, requestedOrgId = null, requestedBranchId = null) {
  if (!user) {
    throw new ForbiddenError('Authenticated identity required');
  }

  const userOrgId = user.organizationId ? String(user.organizationId) : null;
  const userBranchId = user.branchId ? String(user.branchId) : null;

  if (user.role === ROLES.SUPER_ADMIN) {
    return {
      organizationId: requestedOrgId ? String(toObjectId(requestedOrgId, 'organizationId')) : null,
      branchId: requestedBranchId ? String(toObjectId(requestedBranchId, 'branchId')) : null,
      isPlatformWide: !requestedOrgId,
    };
  }

  if (!userOrgId) {
    throw new ForbiddenError('User account is not bound to an organization');
  }

  if (requestedOrgId && String(requestedOrgId) !== userOrgId) {
    throw new ForbiddenError('Cross-organization access is prohibited');
  }

  if (user.role === ROLES.BRANCH_MANAGER || user.role === ROLES.DRIVER) {
    if (!userBranchId && user.role === ROLES.BRANCH_MANAGER) {
      throw new ForbiddenError('Branch manager account is not bound to a branch');
    }
    if (requestedBranchId && userBranchId && String(requestedBranchId) !== userBranchId) {
      throw new ForbiddenError('Cross-branch access is prohibited');
    }
    return {
      organizationId: userOrgId,
      branchId: userBranchId,
      isPlatformWide: false,
    };
  }

  // FLEET_MANAGER and FINANCE_OFFICER: organization-locked, optional branch filter
  return {
    organizationId: userOrgId,
    branchId: requestedBranchId ? String(toObjectId(requestedBranchId, 'branchId')) : null,
    isPlatformWide: false,
  };
}

/**
 * Ensures an existing record belongs to the user's authorized organization and branch.
 */
export function assertRecordScope(user, record) {
  if (!record) return;
  if (user.role === ROLES.SUPER_ADMIN) return;

  const userOrgId = user.organizationId ? String(user.organizationId) : null;
  const recordOrgId = record.organizationId ? String(record.organizationId._id || record.organizationId) : null;

  if (!userOrgId || !recordOrgId || userOrgId !== recordOrgId) {
    throw new ForbiddenError('Access denied: resource belongs to another organization');
  }

  if (user.role === ROLES.BRANCH_MANAGER || user.role === ROLES.DRIVER) {
    const userBranchId = user.branchId ? String(user.branchId) : null;
    const recordBranchId = record.branchId ? String(record.branchId._id || record.branchId) : null;
    if (!userBranchId || (recordBranchId && recordBranchId !== userBranchId)) {
      throw new ForbiddenError('Access denied: resource belongs to another branch');
    }
  }
}

export function buildScopeFilter(user, query = {}) {
  const scope = resolveScope(user, query.organizationId, query.branchId);
  const filter = {};
  if (scope.organizationId) {
    filter.organizationId = toObjectId(scope.organizationId, 'organizationId');
  }
  if (scope.branchId) {
    filter.branchId = toObjectId(scope.branchId, 'branchId');
  }
  return filter;
}
