import UsageEvent from '../models/UsageEvent.js';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const VERIFY_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const FORGOT_PASSWORD_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per image
export const MAX_NOTE_IMAGES = 5; // 5 images per note
export const MAX_NOTE_IMAGES_TOTAL_BYTES = 15 * 1024 * 1024; // 15 MB total per upload

export const USAGE_LIMITS = {
  verify_email: {
    max: 3,
    windowMs: DAY_MS,
    cooldownMs: VERIFY_COOLDOWN_MS,
    label: 'email verification requests',
  },
  forgot_password: {
    max: 3,
    windowMs: DAY_MS,
    cooldownMs: FORGOT_PASSWORD_COOLDOWN_MS,
    label: 'forgot password requests',
  },
  password_change: {
    max: 3,
    windowMs: DAY_MS,
    cooldownMs: 0,
    label: 'password changes',
  },
  account_delete: {
    max: 1,
    windowMs: DAY_MS,
    cooldownMs: 0,
    label: 'account deletion requests',
  },
  avatar_upload: {
    max: 3,
    windowMs: DAY_MS,
    cooldownMs: 0,
    label: 'profile picture uploads',
  },
  note_image_upload: {
    max: 5,
    windowMs: DAY_MS,
    cooldownMs: 0,
    label: 'notes with image attachments',
  },
};

export const formatWaitTime = (ms) => {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  if (totalSec < 60) return `${totalSec} second${totalSec === 1 ? '' : 's'}`;
  const totalMin = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (totalMin < 60) {
    return remSec > 0 ? `${totalMin}m ${remSec}s` : `${totalMin} minute${totalMin === 1 ? '' : 's'}`;
  }
  const hours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  return remMin > 0 ? `${hours}h ${remMin}m` : `${hours} hour${hours === 1 ? '' : 's'}`;
};

const evaluateEvents = (events, rule, now = Date.now()) => {
  if (rule.cooldownMs > 0 && events.length > 0) {
    const newestTs = new Date(events[0].createdAt).getTime();
    const cooldownLeftMs = newestTs + rule.cooldownMs - now;
    if (cooldownLeftMs > 0) {
      return {
        allowed: false,
        reason: 'cooldown',
        retryAfterSec: Math.ceil(cooldownLeftMs / 1000),
        message: `Please wait ${formatWaitTime(cooldownLeftMs)} before making another request.`,
      };
    }
  }

  if (events.length >= rule.max) {
    const oldestTs = new Date(events[events.length - 1].createdAt).getTime();
    const resetLeftMs = Math.max(1000, oldestTs + rule.windowMs - now);
    return {
      allowed: false,
      reason: 'daily_limit',
      retryAfterSec: Math.ceil(resetLeftMs / 1000),
      message: `Daily limit reached (${rule.max} ${rule.label} per 24 hours). Please try again in ${formatWaitTime(resetLeftMs)}.`,
    };
  }

  return { allowed: true, remaining: rule.max - events.length };
};

export const checkUsageLimit = async ({ userId, action }) => {
  const rule = USAGE_LIMITS[action];
  if (!rule) throw new Error(`Unknown usage limit action: ${action}`);

  const now = Date.now();
  const cutoff = new Date(now - rule.windowMs);
  const events = await UsageEvent.find({
    userKey: String(userId),
    action,
    createdAt: { $gt: cutoff },
  })
    .sort({ createdAt: -1 })
    .select('createdAt')
    .lean();

  return evaluateEvents(events, rule, now);
};

export const checkAndConsumeUsage = async ({ userId, action }) => {
  const rule = USAGE_LIMITS[action];
  if (!rule) throw new Error(`Unknown usage limit action: ${action}`);

  const now = Date.now();
  const cutoff = new Date(now - rule.windowMs);
  const userKey = String(userId);

  const events = await UsageEvent.find({
    userKey,
    action,
    createdAt: { $gt: cutoff },
  })
    .sort({ createdAt: -1 })
    .select('createdAt')
    .lean();

  const status = evaluateEvents(events, rule, now);
  if (!status.allowed) {
    return status;
  }

  const doc = await UsageEvent.create({
    userKey,
    action,
    expiresAt: new Date(now + rule.windowMs),
  });

  return {
    allowed: true,
    eventId: doc._id,
    remaining: Math.max(0, status.remaining - 1),
  };
};

export const refundUsage = async (eventId) => {
  if (!eventId) return;
  try {
    await UsageEvent.deleteOne({ _id: eventId });
  } catch (error) {
    console.warn('Could not refund usage event:', error.message);
  }
};

export const sendLimitExceeded = (res, status) => {
  if (status.retryAfterSec) {
    res.setHeader('Retry-After', String(status.retryAfterSec));
  }
  return res.status(429).json({
    message: status.message,
    reason: status.reason,
    retryAfterSec: status.retryAfterSec,
  });
};
