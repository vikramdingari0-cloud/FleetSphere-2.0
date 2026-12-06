import * as fuelService from './fuel.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await fuelService.listFuelRecords(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function create(req, res) {
  const record = await fuelService.createFuelRecord(req.user, req.body, getContext(req));
  return sendSuccess(res, record, 201);
}

export async function efficiency(req, res) {
  const report = await fuelService.getVehicleFuelEfficiency(req.user, req.params.vehicleId);
  return sendSuccess(res, report);
}
