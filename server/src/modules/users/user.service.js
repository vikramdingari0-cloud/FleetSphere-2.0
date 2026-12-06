import bcrypt from 'bcryptjs';
import { ROLES } from '@fleetsphere/shared/constants';
import { User } from './user.model.js';
import { Organization } from '../organizations/organization.model.js';
import { Branch } from '../branches/branch.model.js';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, resolveScope, toObjectId } from '../../utils/scope.js';

export async function listUsers(user, query = {}) {
  const filter = buildScopeFilter(user, query);
  if (query.role) {
    filter.role = query.role;
  }
  if (typeof query.isActive === 'boolean') {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(query, ['firstName', 'lastName', 'email', 'role', 'createdAt'], 'createdAt');
  const [docs, total] = await Promise.all([
    User.find(filter)
      .populate('organizationId', 'name code')
      .populate('branchId', 'name code')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  const items = docs.map((d) => ({
    ...d.toSafeObject(),
    organizationName: d.organizationId?.name || null,
    branchName: d.branchId?.name || null,
  }));

  return { items, meta: { page, limit, total } };
}

export async function getUserById(actor, id) {
  const userDoc = await User.findById(toObjectId(id, 'userId'))
    .populate('organizationId', 'name code')
    .populate('branchId', 'name code');
  if (!userDoc) throw new NotFoundError('User not found');

  if (actor.role !== ROLES.SUPER_ADMIN && String(actor.id) !== String(userDoc._id)) {
    assertRecordScope(actor, userDoc);
  }

  return {
    ...userDoc.toSafeObject(),
    organizationName: userDoc.organizationId?.name || null,
    branchName: userDoc.branchId?.name || null,
  };
}

export async function createUser(actor, payload, context) {
  if (actor.role !== ROLES.SUPER_ADMIN && payload.role === ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Only platform administrators may create SUPER_ADMIN accounts');
  }

  let organizationId = null;
  let branchId = null;

  if (payload.role !== ROLES.SUPER_ADMIN) {
    const scope = resolveScope(actor, payload.organizationId, payload.branchId);
    organizationId = scope.organizationId;
    if (!organizationId) {
      throw new BadRequestError('organizationId is required for organization-scoped roles');
    }
    const org = await Organization.findById(organizationId);
    if (!org || !org.isActive) {
      throw new BadRequestError('Target organization is missing or inactive');
    }

    if (payload.role === ROLES.BRANCH_MANAGER || payload.role === ROLES.DRIVER) {
      branchId = payload.branchId ? String(toObjectId(payload.branchId, 'branchId')) : scope.branchId;
      if (!branchId) {
        throw new BadRequestError(`branchId is required for ${payload.role} accounts`);
      }
      const branch = await Branch.findOne({ _id: branchId, organizationId });
      if (!branch) {
        throw new BadRequestError('Branch does not belong to the specified organization');
      }
    } else if (payload.branchId) {
      const branch = await Branch.findOne({ _id: toObjectId(payload.branchId, 'branchId'), organizationId });
      if (!branch) {
        throw new BadRequestError('Branch does not belong to the specified organization');
      }
      branchId = String(branch._id);
    }
  }

  const passwordHash = await bcrypt.hash(payload.password, 12);
  const created = await User.create({
    organizationId,
    branchId,
    driverId: payload.driverId ? toObjectId(payload.driverId, 'driverId') : null,
    firstName: payload.firstName,
    lastName: payload.lastName,
    email: payload.email,
    phone: payload.phone || '',
    passwordHash,
    role: payload.role,
    permissions: payload.permissions || [],
    isActive: payload.isActive ?? true,
  });

  await recordAuditEvent({
    actor,
    organizationId: created.organizationId,
    branchId: created.branchId,
    action: 'USER_CREATED',
    resourceType: 'User',
    resourceId: created._id,
    changes: { after: { email: created.email, role: created.role, isActive: created.isActive } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return created.toSafeObject();
}

export async function updateUser(actor, id, payload, context) {
  const userDoc = await User.findById(toObjectId(id, 'userId'));
  if (!userDoc) throw new NotFoundError('User not found');

  if (actor.role !== ROLES.SUPER_ADMIN) {
    assertRecordScope(actor, userDoc);
    if (userDoc.role === ROLES.SUPER_ADMIN || payload.role === ROLES.SUPER_ADMIN) {
      throw new ForbiddenError('Cannot modify SUPER_ADMIN privileges');
    }
  }

  const before = { role: userDoc.role, branchId: userDoc.branchId, isActive: userDoc.isActive, permissions: userDoc.permissions };

  if (payload.branchId !== undefined) {
    if (payload.branchId === null) {
      userDoc.branchId = null;
    } else {
      const branch = await Branch.findOne({
        _id: toObjectId(payload.branchId, 'branchId'),
        organizationId: userDoc.organizationId,
      });
      if (!branch) throw new BadRequestError('Branch does not belong to the user organization');
      userDoc.branchId = branch._id;
    }
  }

  if (payload.firstName !== undefined) userDoc.firstName = payload.firstName;
  if (payload.lastName !== undefined) userDoc.lastName = payload.lastName;
  if (payload.phone !== undefined) userDoc.phone = payload.phone;
  if (payload.role !== undefined) userDoc.role = payload.role;
  if (payload.permissions !== undefined) userDoc.permissions = payload.permissions;
  if (payload.isActive !== undefined) {
    if (String(actor.id) === String(userDoc._id) && payload.isActive === false) {
      throw new BadRequestError('You cannot deactivate your own active account');
    }
    userDoc.isActive = payload.isActive;
    if (!payload.isActive) {
      await RefreshToken.updateMany(
        { userId: userDoc._id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'ACCOUNT_DEACTIVATED' } }
      );
    }
  }

  await userDoc.save();

  await recordAuditEvent({
    actor,
    organizationId: userDoc.organizationId,
    branchId: userDoc.branchId,
    action: 'USER_UPDATED',
    resourceType: 'User',
    resourceId: userDoc._id,
    changes: {
      before,
      after: { role: userDoc.role, branchId: userDoc.branchId, isActive: userDoc.isActive, permissions: userDoc.permissions },
    },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return userDoc.toSafeObject();
}

export async function updateOwnProfile(actor, payload, context) {
  const userDoc = await User.findById(actor.id);
  if (!userDoc) throw new NotFoundError('User not found');

  if (payload.firstName !== undefined) userDoc.firstName = payload.firstName;
  if (payload.lastName !== undefined) userDoc.lastName = payload.lastName;
  if (payload.phone !== undefined) userDoc.phone = payload.phone;
  await userDoc.save();

  await recordAuditEvent({
    actor,
    organizationId: userDoc.organizationId,
    branchId: userDoc.branchId,
    action: 'USER_PROFILE_UPDATED',
    resourceType: 'User',
    resourceId: userDoc._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return userDoc.toSafeObject();
}
