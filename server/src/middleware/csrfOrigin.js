import env from '../config/env.js';
import { ForbiddenError } from '../utils/errors.js';

/**
 * Verifies Origin / Referer on cookie-authenticated endpoints (/auth/refresh, /auth/logout)
 * when an Origin header is supplied by a browser, preventing cross-site cookie forgery.
 */
export function verifyCookieOrigin(req, _res, next) {
  const origin = req.get('origin');
  if (!origin) {
    return next();
  }

  const allowedOrigins = env.CLIENT_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (!allowedOrigins.includes(origin)) {
    return next(new ForbiddenError('Request origin is not permitted for cookie session operations'));
  }

  return next();
}
