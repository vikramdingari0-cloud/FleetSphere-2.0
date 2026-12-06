import * as mapService from './map.service.js';
import { sendSuccess } from '../../utils/errors.js';

export async function config(_req, res) {
  return sendSuccess(res, mapService.getMapConfig());
}

export async function fleetPositions(req, res) {
  const data = await mapService.getFleetMapData(req.user, req.query);
  return sendSuccess(res, data);
}

export async function calculateRoute(req, res) {
  const result = await mapService.computeRoute(req.body);
  return sendSuccess(res, result);
}
