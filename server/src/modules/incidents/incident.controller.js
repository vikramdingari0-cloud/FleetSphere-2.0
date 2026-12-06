import * as incidentService from './incident.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await incidentService.listIncidents(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const incident = await incidentService.getIncidentById(req.user, req.params.id);
  return sendSuccess(res, incident);
}

export async function create(req, res) {
  const incident = await incidentService.createIncident(req.user, req.body, getContext(req));
  return sendSuccess(res, incident, 201);
}

export async function update(req, res) {
  const incident = await incidentService.updateIncident(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, incident);
}
