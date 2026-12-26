import crypto from 'crypto';
import AuthToken from '../models/AuthToken.js';

export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const RESET_PASSWORD_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const RESEND_COOLDOWN_MS = 60 * 1000; // 1 minute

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
