import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../../config/env.js';
import { User } from '../users/user.model.js';
import { RefreshToken } from './refreshToken.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { sendEmail } from '../../utils/mailer.js';
import { withResourceLocks } from '../../utils/lock.js';

export const REFRESH_COOKIE_NAME = 'fs_refresh_token';

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateOpaqueToken() {
  return crypto.randomBytes(48).toString('hex');
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      organizationId: user.organizationId ? String(user.organizationId) : null,
      branchId: user.branchId ? String(user.branchId) : null,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL }
  );
}

export function getRefreshCookieOptions() {
  const maxAgeMs = env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000;
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' ? true : env.COOKIE_SECURE,
    sameSite: env.NODE_ENV === 'production' && env.COOKIE_SAME_SITE === 'lax' ? 'none' : env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
    maxAge: maxAgeMs,
  };
}

async function issueSessionTokens(user, { familyId = null, ipAddress = null, userAgent = null } = {}) {
  const rawRefresh = generateOpaqueToken();
  const tokenHash = hashToken(rawRefresh);
  const resolvedFamilyId = familyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    familyId: resolvedFamilyId,
    expiresAt,
    ipAddress,
    userAgent,
  });

  const accessToken = signAccessToken(user);
  return { accessToken, rawRefresh, tokenHash, familyId: resolvedFamilyId };
}

export async function login({ email, password }, context) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    await recordAuditEvent({
      actor: { id: user._id, email: user.email, role: user.role, organizationId: user.organizationId, branchId: user.branchId },
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'User',
      resourceId: user._id,
      correlationId: context.correlationId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!user.isActive) {
    throw new ForbiddenError('Account is deactivated. Contact your administrator.');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const { accessToken, rawRefresh } = await issueSessionTokens(user, context);

  await recordAuditEvent({
    actor: { id: user._id, email: user.email, role: user.role, organizationId: user.organizationId, branchId: user.branchId },
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: user._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    accessToken,
    rawRefresh,
    user: user.toSafeObject(),
  };
}

export async function refreshSession(rawRefreshToken, context) {
  if (!rawRefreshToken) {
    throw new UnauthorizedError('Refresh token missing');
  }

  const incomingHash = hashToken(rawRefreshToken);

  return withResourceLocks([`refresh:${incomingHash}`], async () => {
    const existing = await RefreshToken.findOne({ tokenHash: incomingHash });

    if (!existing) {
      throw new UnauthorizedError('Refresh session not found');
    }

    if (existing.revokedAt) {
      // Reuse of an already-rotated token indicates potential theft: revoke entire token family.
      await RefreshToken.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: 'REUSE_DETECTED' } }
      );
      await recordAuditEvent({
        actor: { id: existing.userId },
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        resourceType: 'RefreshToken',
        resourceId: existing._id,
        metadata: { familyId: existing.familyId },
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
      throw new UnauthorizedError('Refresh token reuse detected; session revoked');
    }

    if (existing.expiresAt <= new Date()) {
      throw new UnauthorizedError('Refresh session expired');
    }

    const user = await User.findById(existing.userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Account unavailable');
    }

    const { accessToken, rawRefresh, tokenHash: newHash } = await issueSessionTokens(user, {
      familyId: existing.familyId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    existing.revokedAt = new Date();
    existing.revokedReason = 'ROTATED';
    existing.replacedByTokenHash = newHash;
    await existing.save();

    return {
      accessToken,
      rawRefresh,
      user: user.toSafeObject(),
    };
  });
}

export async function logout(rawRefreshToken, actor, context) {
  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    const tokenDoc = await RefreshToken.findOneAndUpdate(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT' } }
    );

    if (tokenDoc) {
      await recordAuditEvent({
        actor: actor || { id: tokenDoc.userId },
        action: 'AUTH_LOGOUT',
        resourceType: 'RefreshToken',
        resourceId: tokenDoc._id,
        correlationId: context.correlationId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    }
  }
}

export async function logoutAll(user, context) {
  await RefreshToken.updateMany(
    { userId: user.id, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'LOGOUT_ALL' } }
  );

  await recordAuditEvent({
    actor: user,
    action: 'AUTH_LOGOUT_ALL',
    resourceType: 'User',
    resourceId: user.id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function listSessions(userId) {
  const sessions = await RefreshToken.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .select('familyId ipAddress userAgent expiresAt createdAt')
    .lean();

  return sessions.map((s) => ({
    id: String(s._id),
    familyId: s.familyId,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    expiresAt: s.expiresAt,
    createdAt: s.createdAt,
  }));
}

export async function revokeSession(user, sessionId, context) {
  const session = await RefreshToken.findOne({ _id: sessionId, userId: user.id });
  if (!session) {
    throw new NotFoundError('Session not found');
  }
  session.revokedAt = new Date();
  session.revokedReason = 'USER_REVOKED';
  await session.save();

  await recordAuditEvent({
    actor: user,
    action: 'AUTH_SESSION_REVOKED',
    resourceType: 'RefreshToken',
    resourceId: session._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function changePassword(user, { currentPassword, newPassword }, context) {
  const userDoc = await User.findById(user.id).select('+passwordHash');
  if (!userDoc) throw new NotFoundError('User not found');

  const valid = await bcrypt.compare(currentPassword, userDoc.passwordHash);
  if (!valid) {
    throw new BadRequestError('Current password is incorrect');
  }

  userDoc.passwordHash = await bcrypt.hash(newPassword, 12);
  userDoc.mustChangePassword = false;
  await userDoc.save();

  await RefreshToken.updateMany(
    { userId: userDoc._id, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' } }
  );

  await recordAuditEvent({
    actor: user,
    action: 'AUTH_PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: userDoc._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
}

export async function forgotPassword(email, context) {
  const user = await User.findOne({ email });
  if (!user || !user.isActive) {
    // Always return identical success message to prevent user enumeration
    return { message: 'If an active account matches that email, reset instructions have been issued.' };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  user.resetPasswordTokenHash = hashToken(rawToken);
  user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  const resetUrl = `${env.CLIENT_ORIGIN}/reset-password?token=${rawToken}`;
  await sendEmail({
    to: user.email,
    subject: 'FleetSphere Password Reset Request',
    text: `Use the following link within 30 minutes to reset your FleetSphere password: ${resetUrl}`,
  });

  await recordAuditEvent({
    actor: { id: user._id, email: user.email, role: user.role, organizationId: user.organizationId, branchId: user.branchId },
    action: 'AUTH_PASSWORD_RESET_REQUESTED',
    resourceType: 'User',
    resourceId: user._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return { message: 'If an active account matches that email, reset instructions have been issued.' };
}

export async function resetPassword({ token, newPassword }, context) {
  const tokenHash = hashToken(token);
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!user) {
    throw new BadRequestError('Password reset token is invalid or expired');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpiresAt = null;
  user.mustChangePassword = false;
  await user.save();

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' } }
  );

  await recordAuditEvent({
    actor: { id: user._id, email: user.email, role: user.role, organizationId: user.organizationId, branchId: user.branchId },
    action: 'AUTH_PASSWORD_RESET_COMPLETED',
    resourceType: 'User',
    resourceId: user._id,
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return { message: 'Password has been reset successfully. Please sign in.' };
}
