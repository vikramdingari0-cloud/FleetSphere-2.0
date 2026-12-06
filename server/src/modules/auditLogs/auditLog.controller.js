import * as auditService from './auditLog.service.js';
import { sendPaginated } from '../../utils/errors.js';

export async function list(req, res) {
  const result = await auditService.listAuditLogs(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}
