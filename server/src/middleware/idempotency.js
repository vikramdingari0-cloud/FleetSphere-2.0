import { IdempotencyRecord } from './idempotency.model.js';
import { withResourceLocks } from '../utils/lock.js';

/**
 * Optional Idempotency-Key middleware for critical mutating endpoints.
 * When a client provides `Idempotency-Key`, replays return the stored response
 * instead of executing duplicate mutations.
 */
export function idempotencyMiddleware(req, res, next) {
  const key = req.get('idempotency-key');
  if (!key || !req.user?.id) {
    return next();
  }

  const trimmedKey = key.trim().slice(0, 128);
  const actorId = String(req.user.id);
  const method = req.method;
  const routePath = req.baseUrl + req.path;
  const lockKey = `idem:${actorId}:${method}:${routePath}:${trimmedKey}`;

  return withResourceLocks([lockKey], async () => {
    const existing = await IdempotencyRecord.findOne({
      actorId,
      method,
      path: routePath,
      key: trimmedKey,
    }).lean();

    if (existing) {
      res.setHeader('X-Idempotent-Replay', 'true');
      return res.status(existing.statusCode).json(existing.responseBody);
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        IdempotencyRecord.create({
          actorId,
          method,
          path: routePath,
          key: trimmedKey,
          statusCode: res.statusCode,
          responseBody: body,
        }).catch(() => {});
      }
      return originalJson(body);
    };

    return next();
  }).catch(next);
}
