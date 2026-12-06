import { AuditLog } from './auditLog.model.js';
import { buildScopeFilter, toObjectId } from '../../utils/scope.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import logger from '../../utils/logger.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'refreshToken',
  'token',
  'tokenHash',
  'accessToken',
  'secret',
  'resetPasswordToken',
  'resetPasswordTokenHash',
]);

function scrubSensitive(obj) {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(scrubSensitive);
  if (obj instanceof Date || typeof obj !== 'object') return obj;

  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(k)) {
      clean[k] = '[REDACTED]';
    } else {
      clean[k] = scrubSensitive(v);
    }
  }
  return clean;
}

export async function recordAuditEvent({
  actor = null,
  organizationId = null,
  branchId = null,
  action,
  resourceType,
  resourceId = null,
  changes = null,
  metadata = null,
  correlationId = null,
  ipAddress = null,
  userAgent = null,
  session = null,
}) {
  try {
    const doc = {
      actorId: actor?.id || actor?._id || null,
      actorEmail: actor?.email || null,
      actorRole: actor?.role || null,
      organizationId: organizationId || actor?.organizationId || null,
      branchId: branchId || actor?.branchId || null,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      changes: scrubSensitive(changes),
      metadata: scrubSensitive(metadata),
      correlationId,
      ipAddress,
      userAgent,
    };

    if (session) {
      await AuditLog.create([doc], { session });
    } else {
      await AuditLog.create(doc);
    }
  } catch (err) {
    logger.error({ err, action, resourceType, correlationId }, 'Failed to persist audit log');
  }
}

export async function listAuditLogs(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (query.action) {
    filter.action = query.action;
  }
  if (query.resourceType) {
    filter.resourceType = query.resourceType;
  }
  if (query.actorId) {
    filter.actorId = toObjectId(query.actorId, 'actorId');
  }
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(query.to);
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ action: rx }, { resourceType: rx }, { actorEmail: rx }, { correlationId: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(query, ['createdAt', 'action', 'resourceType'], 'createdAt');

  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}
