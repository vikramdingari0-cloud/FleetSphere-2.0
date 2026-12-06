import * as userService from './user.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await userService.listUsers(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const user = await userService.getUserById(req.user, req.params.id);
  return sendSuccess(res, user);
}

export async function create(req, res) {
  const user = await userService.createUser(req.user, req.body, getContext(req));
  return sendSuccess(res, user, 201);
}

export async function update(req, res) {
  const user = await userService.updateUser(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, user);
}

export async function updateProfile(req, res) {
  const user = await userService.updateOwnProfile(req.user, req.body, getContext(req));
  return sendSuccess(res, user);
}
