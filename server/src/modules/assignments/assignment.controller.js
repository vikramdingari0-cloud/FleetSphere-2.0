import * as assignmentService from './assignment.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await assignmentService.listAssignments(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const assignment = await assignmentService.getAssignmentById(req.user, req.params.id);
  return sendSuccess(res, assignment);
}

export async function create(req, res) {
  const assignment = await assignmentService.createAssignment(req.user, req.body, getContext(req));
  return sendSuccess(res, assignment, 201);
}

export async function cancel(req, res) {
  const assignment = await assignmentService.cancelAssignment(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, assignment);
}
