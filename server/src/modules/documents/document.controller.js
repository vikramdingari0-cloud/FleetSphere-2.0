import * as documentService from './document.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await documentService.listDocuments(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function upload(req, res) {
  const doc = await documentService.uploadDocument(req.user, req.file, req.body, getContext(req));
  return sendSuccess(res, doc, 201);
}

export async function download(req, res) {
  const { doc, stream } = await documentService.getDocumentForDownload(req.user, req.params.id, getContext(req));
  const safeName = doc.originalName.replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  stream.pipe(res);
}

export async function remove(req, res) {
  const result = await documentService.deleteDocument(req.user, req.params.id, getContext(req));
  return sendSuccess(res, result);
}
