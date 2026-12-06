import * as maintenanceService from './maintenance.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await maintenanceService.listMaintenanceRecords(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function reminders(req, res) {
  const items = await maintenanceService.getMaintenanceReminders(req.user, req.query);
  return sendSuccess(res, items);
}

export async function create(req, res) {
  const record = await maintenanceService.createMaintenanceRecord(req.user, req.body, getContext(req));
  return sendSuccess(res, record, 201);
}

export async function start(req, res) {
  const record = await maintenanceService.startMaintenance(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, record);
}

export async function complete(req, res) {
  const record = await maintenanceService.completeMaintenance(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, record);
}
