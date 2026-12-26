import crypto from 'crypto';
import AuthToken from '../models/AuthToken.js';

export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const RESET_PASSWORD_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const RESEND_COOLDOWN_MS = 60 * 1000; // 1 minute
export const FORGOT_PASSWORD_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_RESET_FAILED_ATTEMPTS = 3;

export const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

export const issueAuthToken = async ({ userId, purpose, ttlMs }) => {
  await AuthToken.deleteMany({ userId, purpose });

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMs);

  await AuthToken.create({
    userId,
    purpose,
    tokenHash,
    failedAttempts: 0,
    expiresAt,
  });

  return rawToken;
};

export const hasRecentToken = async ({ userId, purpose, cooldownMs = RESEND_COOLDOWN_MS }) => {
  const cutoff = new Date(Date.now() - cooldownMs);
  const recent = await AuthToken.findOne({
    userId,
    purpose,
    createdAt: { $gt: cutoff },
  }).select('_id');
  return Boolean(recent);
};

export const findActiveAuthToken = async ({ rawToken, purpose }) => {
  if (!rawToken || typeof rawToken !== 'string') return null;

  const tokenHash = hashToken(rawToken.trim());
  return AuthToken.findOne({
    tokenHash,
    purpose,
    expiresAt: { $gt: new Date() },
  });
};

export const recordFailedTokenAttempt = async (
  tokenId,
  maxAttempts = MAX_RESET_FAILED_ATTEMPTS
) => {
  const updated = await AuthToken.findOneAndUpdate(
    { _id: tokenId },
    { $inc: { failedAttempts: 1 } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    return { locked: true, remainingAttempts: 0 };
  }

  if (updated.failedAttempts >= maxAttempts) {
    await AuthToken.deleteOne({ _id: tokenId });
    return { locked: true, remainingAttempts: 0 };
  }

  return {
    locked: false,
    remainingAttempts: maxAttempts - updated.failedAttempts,
  };
};

// Atomic consume prevents replay or double-click race conditions
export const consumeAuthToken = async ({ rawToken, purpose }) => {
  if (!rawToken || typeof rawToken !== 'string') return null;

  const tokenHash = hashToken(rawToken.trim());
  const doc = await AuthToken.findOneAndDelete({
    tokenHash,
    purpose,
    expiresAt: { $gt: new Date() },
  });

  return doc ? doc.userId : null;
};

export const consumeAuthTokenById = async (tokenId, maxAttempts = MAX_RESET_FAILED_ATTEMPTS) => {
  const doc = await AuthToken.findOneAndDelete({
    _id: tokenId,
    expiresAt: { $gt: new Date() },
    failedAttempts: { $lt: maxAttempts },
  });

  return doc ? doc.userId : null;
};
