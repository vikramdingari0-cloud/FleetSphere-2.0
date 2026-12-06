import { ValidationError } from '../utils/errors.js';

/**
 * Validates req.body, req.query, and/or req.params using Zod schemas.
 * Stores validated query on req.validatedQuery (Express 5 safe) and body on req.body.
 */
export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    const errors = [];

    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) {
        errors.push(...result.error.errors.map((e) => ({ target: 'params', path: e.path.join('.'), message: e.message })));
      } else {
        Object.assign(req.params, result.data);
      }
    }

    if (query) {
      const result = query.safeParse(req.query);
      if (!result.success) {
        errors.push(...result.error.errors.map((e) => ({ target: 'query', path: e.path.join('.'), message: e.message })));
      } else {
        req.validatedQuery = result.data;
      }
    }

    if (body) {
      const result = body.safeParse(req.body);
      if (!result.success) {
        errors.push(...result.error.errors.map((e) => ({ target: 'body', path: e.path.join('.'), message: e.message })));
      } else {
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      return next(new ValidationError('Request validation failed', errors));
    }

    return next();
  };
}
