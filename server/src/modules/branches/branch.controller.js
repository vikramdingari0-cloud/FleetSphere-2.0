import * as branchService from './branch.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await branchService.listBranches(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const branch = await branchService.getBranchById(req.user, req.params.id);
  return sendSuccess(res, branch);
}

export async function create(req, res) {
  const branch = await branchService.createBranch(req.user, req.body, getContext(req));
  return sendSuccess(res, branch, 201);
}

export async function update(req, res) {
  const branch = await branchService.updateBranch(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, branch);
}
