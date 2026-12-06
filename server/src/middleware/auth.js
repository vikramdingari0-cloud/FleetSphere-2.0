import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { User } from '../modules/users/user.model.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Missing access token');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    } catch {
      throw new UnauthorizedError('Access token is invalid or expired');
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedError('Authenticated user account not found');
    }
    if (!user.isActive) {
      throw new ForbiddenError('User account is suspended or deactivated');
    }

    req.user = user.toSafeObject();
    req.user._id = user._id;
    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError(`Role ${req.user.role} is not permitted for this operation`));
    }
    return next();
  };
}
