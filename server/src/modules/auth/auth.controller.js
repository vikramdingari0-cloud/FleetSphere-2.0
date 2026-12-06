import * as authService from './auth.service.js';
import { sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function login(req, res) {
  const result = await authService.login(req.body, getContext(req));
  res.cookie(authService.REFRESH_COOKIE_NAME, result.rawRefresh, authService.getRefreshCookieOptions());
  return sendSuccess(res, {
    accessToken: result.accessToken,
    user: result.user,
  });
}

export async function refresh(req, res) {
  const rawToken = req.cookies?.[authService.REFRESH_COOKIE_NAME];
  const result = await authService.refreshSession(rawToken, getContext(req));
  res.cookie(authService.REFRESH_COOKIE_NAME, result.rawRefresh, authService.getRefreshCookieOptions());
  return sendSuccess(res, {
    accessToken: result.accessToken,
    user: result.user,
  });
}

export async function logout(req, res) {
  const rawToken = req.cookies?.[authService.REFRESH_COOKIE_NAME];
  await authService.logout(rawToken, req.user || null, getContext(req));
  res.clearCookie(authService.REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  return sendSuccess(res, { message: 'Logged out successfully' });
}

export async function logoutAll(req, res) {
  await authService.logoutAll(req.user, getContext(req));
  res.clearCookie(authService.REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  return sendSuccess(res, { message: 'All active sessions revoked' });
}

export async function me(req, res) {
  return sendSuccess(res, { user: req.user });
}

export async function listSessions(req, res) {
  const sessions = await authService.listSessions(req.user.id);
  return sendSuccess(res, sessions);
}

export async function revokeSession(req, res) {
  await authService.revokeSession(req.user, req.params.sessionId, getContext(req));
  return sendSuccess(res, { message: 'Session revoked' });
}

export async function changePassword(req, res) {
  await authService.changePassword(req.user, req.body, getContext(req));
  res.clearCookie(authService.REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  return sendSuccess(res, { message: 'Password updated. Please sign in again.' });
}

export async function forgotPassword(req, res) {
  const result = await authService.forgotPassword(req.body.email, getContext(req));
  return sendSuccess(res, result);
}

export async function resetPassword(req, res) {
  const result = await authService.resetPassword(req.body, getContext(req));
  return sendSuccess(res, result);
}
