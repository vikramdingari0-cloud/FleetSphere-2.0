import * as driverService from './driver.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await driverService.listDrivers(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const driver = await driverService.getDriverById(req.user, req.params.id);
  return sendSuccess(res, driver);
}

export async function history(req, res) {
  const data = await driverService.getDriverHistory(req.user, req.params.id);
  return sendSuccess(res, data);
}

export async function create(req, res) {
  const driver = await driverService.createDriver(req.user, req.body, getContext(req));
  return sendSuccess(res, driver, 201);
}

export async function update(req, res) {
  const driver = await driverService.updateDriver(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, driver);
}
