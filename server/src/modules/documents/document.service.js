import { ROLES } from '@fleetsphere/shared/constants';
import { Document } from './document.model.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Driver } from '../drivers/driver.model.js';
import { Trip } from '../trips/trip.model.js';
import { Expense } from '../expenses/expense.model.js';
import { Incident } from '../incidents/incident.model.js';
import { MaintenanceRecord } from '../maintenance/maintenance.model.js';
import { Organization } from '../organizations/organization.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import {
  deleteStoredFile,
  detectAndValidateFileType,
  getFileStream,
  storeFileBuffer,
} from '../../utils/storage.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, toObjectId } from '../../utils/scope.js';

const ENTITY_MODELS = {
  Vehicle,
  Driver,
  Trip,
  Expense,
  Incident,
  MaintenanceRecord,
  Organization,
};

async function verifyRelatedEntityAccess(user, entityType, entityId) {
  const Model = ENTITY_MODELS[entityType];
  if (!Model) throw new BadRequestError('Unsupported relatedEntityType');

  const doc = await Model.findById(toObjectId(entityId, 'relatedEntityId')).lean();
  if (!doc) throw new NotFoundError(`${entityType} not found`);

  const orgId = entityType === 'Organization' ? doc._id : doc.organizationId;
  const branchId = doc.branchId || null;

  assertRecordScope(user, { organizationId: orgId, branchId });
  return { organizationId: orgId, branchId };
}

export async function listDocuments(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER) {
    filter.$or = [
      { uploadedBy: toObjectId(user.id, 'userId') },
      ...(user.driverId
        ? [{ relatedEntityType: 'Driver', relatedEntityId: toObjectId(user.driverId, 'driverId') }]
        : []),
    ];
  }

  if (query.category) filter.category = query.category;
  if (query.relatedEntityType) filter.relatedEntityType = query.relatedEntityType;
  if (query.relatedEntityId) filter.relatedEntityId = toObjectId(query.relatedEntityId, 'relatedEntityId');
  if (query.expiringWithinDays) {
    const cutoff = new Date(Date.now() + Number(query.expiringWithinDays) * 24 * 60 * 60 * 1000);
    filter.expiryDate = { $ne: null, $lte: cutoff };
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    const clause = [{ title: rx }, { originalName: rx }, { notes: rx }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: clause }];
      delete filter.$or;
    } else {
      filter.$or = clause;
    }
  }

  const { page, limit, skip, sort } = parsePagination(query, ['createdAt', 'expiryDate', 'title', 'category'], 'createdAt');
  const [items, total] = await Promise.all([
    Document.find(filter)
      .populate('branchId', 'name code')
      .populate('uploadedBy', 'firstName lastName role')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Document.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function uploadDocument(user, file, payload, context) {
  if (!file || !file.buffer) {
    throw new BadRequestError('A valid file upload is required');
  }

  const { organizationId, branchId: entityBranchId } = await verifyRelatedEntityAccess(
    user,
    payload.relatedEntityType,
    payload.relatedEntityId
  );

  const { mimeType, ext } = await detectAndValidateFileType(file.buffer, file.originalname);
  const { storageProvider, storageKey } = await storeFileBuffer({
    buffer: file.buffer,
    organizationId,
    ext,
  });

  let doc;
  try {
    doc = await Document.create({
      organizationId,
      branchId: entityBranchId || (payload.branchId ? toObjectId(payload.branchId, 'branchId') : null),
      category: payload.category,
      title: payload.title,
      relatedEntityType: payload.relatedEntityType,
      relatedEntityId: toObjectId(payload.relatedEntityId, 'relatedEntityId'),
      originalName: file.originalname,
      mimeType,
      sizeBytes: file.size,
      storageProvider,
      storageKey,
      expiryDate: payload.expiryDate || null,
      notes: payload.notes || '',
      uploadedBy: user.id,
    });
  } catch (err) {
    await deleteStoredFile({ storageProvider, storageKey });
    throw err;
  }

  await recordAuditEvent({
    actor: user,
    organizationId: doc.organizationId,
    branchId: doc.branchId,
    action: 'DOCUMENT_UPLOADED',
    resourceType: 'Document',
    resourceId: doc._id,
    changes: {
      after: {
        category: doc.category,
        title: doc.title,
        relatedEntityType: doc.relatedEntityType,
        mimeType: doc.mimeType,
      },
    },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  const safe = doc.toObject();
  delete safe.storageKey;
  return safe;
}

export async function getDocumentForDownload(user, id, context) {
  const doc = await Document.findById(toObjectId(id, 'documentId')).select('+storageKey').lean();
  if (!doc) throw new NotFoundError('Document not found');

  assertRecordScope(user, doc);

  if (
    user.role === ROLES.DRIVER &&
    String(doc.uploadedBy) !== String(user.id) &&
    !(doc.relatedEntityType === 'Driver' && String(doc.relatedEntityId) === String(user.driverId))
  ) {
    throw new ForbiddenError('Access denied: document belongs to another user or entity');
  }

  const stream = await getFileStream({
    storageProvider: doc.storageProvider,
    storageKey: doc.storageKey,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: doc.organizationId,
    branchId: doc.branchId,
    action: 'DOCUMENT_ACCESSED',
    resourceType: 'Document',
    resourceId: doc._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return { doc, stream };
}

export async function deleteDocument(user, id, context) {
  const doc = await Document.findById(toObjectId(id, 'documentId')).select('+storageKey');
  if (!doc) throw new NotFoundError('Document not found');

  assertRecordScope(user, doc);

  await deleteStoredFile({
    storageProvider: doc.storageProvider,
    storageKey: doc.storageKey,
  });
  await doc.deleteOne();

  await recordAuditEvent({
    actor: user,
    organizationId: doc.organizationId,
    branchId: doc.branchId,
    action: 'DOCUMENT_DELETED',
    resourceType: 'Document',
    resourceId: doc._id,
    changes: { before: { title: doc.title, category: doc.category } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return { deleted: true, id: String(doc._id) };
}
