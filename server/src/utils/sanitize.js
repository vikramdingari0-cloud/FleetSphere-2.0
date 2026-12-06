/**
 * Express 5-safe recursive NoSQL injection sanitizer.
 * Strips keys beginning with '$' or containing '.' from objects in-place
 * without reassigning Express 5's read-only req.query getter.
 */
export function sanitizeValue(value) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = sanitizeValue(value[i]);
    }
    return value;
  }

  if (value && typeof value === 'object' && !(value instanceof Date) && !Buffer.isBuffer(value)) {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        value[key] = sanitizeValue(value[key]);
      }
    }
  }

  return value;
}

export function sanitizeRequestMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeValue(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeValue(req.query);
  }
  next();
}
