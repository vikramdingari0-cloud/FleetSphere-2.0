import * as orgService from './organization.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await orgService.listOrganizations(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const org = await orgService.getOrganizationById(req.user, req.params.id);
  return sendSuccess(res, org);
}

export async function create(req, res) {
  const org = await orgService.createOrganization(req.user, req.body, getContext(req));
  return sendSuccess(res, org, 201);
}

export async function update(req, res) {
  const org = await orgService.updateOrganization(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, org);
}
