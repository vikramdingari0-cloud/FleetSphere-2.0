import * as vehicleService from './vehicle.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await vehicleService.listVehicles(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const vehicle = await vehicleService.getVehicleById(req.user, req.params.id);
  return sendSuccess(res, vehicle);
}

export async function history(req, res) {
  const data = await vehicleService.getVehicleHistory(req.user, req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const vehicle = await vehicleService.createVehicle(req.user, req.body, getContext(req));
  return sendSuccess(res, vehicle, 201);
}

export async function update(req, res) {
  const vehicle = await vehicleService.updateVehicle(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, vehicle);
}

export async function transitionStatus(req, res) {
  const vehicle = await vehicleService.transitionVehicleStatus(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, vehicle);
}
