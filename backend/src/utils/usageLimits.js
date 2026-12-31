import crypto from 'crypto';
import mongoose from 'mongoose';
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
  ai_request: {
    max: 20,
    windowMs: DAY_MS,
    cooldownMs: 0,
    label: 'AI requests',
  },
  rag_ask: {
    max: 15,
    windowMs: DAY_MS,
    cooldownMs: 0,
    label: 'Ask your notes requests',
  },
  smart_search: {
    max: 30,
    windowMs: DAY_MS,
    cooldownMs: 0,
    label: 'Smart search requests',
  },
};

const BUCKET_COLLECTION = 'usage_buckets';
const EVENT_ID_SEPARATOR = '::';
let bucketIndexReady = false;

const getBucketsCollection = () => {
  const col = mongoose.connection.collection(BUCKET_COLLECTION);
  if (!bucketIndexReady) {
    bucketIndexReady = true;
    col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {
      bucketIndexReady = false;
    });
  }
  return col;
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

const toSortedEvents = (bucketEvents, cutoffMs) =>
  (Array.isArray(bucketEvents) ? bucketEvents : [])
    .filter((ev) => ev?.at && new Date(ev.at).getTime() > cutoffMs)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .map((ev) => ({ createdAt: ev.at }));

export const checkUsageLimit = async ({ userId, action }) => {
  const rule = USAGE_LIMITS[action];
  if (!rule) throw new Error(`Unknown usage limit action: ${action}`);

  const now = Date.now();
  const bucketId = `${String(userId)}:${action}`;
  const doc = await getBucketsCollection().findOne({ _id: bucketId });
  const events = toSortedEvents(doc?.events, now - rule.windowMs);

  return evaluateEvents(events, rule, now);
};

// Single-document atomic findOneAndUpdate pipeline prevents parallel race conditions
export const checkAndConsumeUsage = async ({ userId, action }) => {
  const rule = USAGE_LIMITS[action];
  if (!rule) throw new Error(`Unknown usage limit action: ${action}`);

  const userKey = String(userId);
  const bucketId = `${userKey}:${action}`;
  const tokenId = crypto.randomUUID();
  const nowMs = Date.now();
  const now = new Date(nowMs);
  const cutoff = new Date(nowMs - rule.windowMs);
  const cooldownCutoff = new Date(nowMs - rule.cooldownMs);
  const expiresAt = new Date(nowMs + rule.windowMs);

  const canAppendConditions = [{ $lt: [{ $size: '$activeEvents' }, rule.max] }];
  if (rule.cooldownMs > 0) {
    canAppendConditions.push({
      $or: [
        { $eq: [{ $size: '$activeEvents' }, 0] },
        { $lte: [{ $max: '$activeEvents.at' }, cooldownCutoff] },
      ],
    });
  }

  const pipeline = [
    {
      $set: {
        userKey,
        action,
        activeEvents: {
          $filter: {
            input: { $ifNull: ['$events', []] },
            as: 'ev',
            cond: { $gt: ['$$ev.at', cutoff] },
          },
        },
      },
    },
    {
      $set: {
        events: {
          $cond: {
            if: { $and: canAppendConditions },
            then: { $concatArrays: ['$activeEvents', [{ id: tokenId, at: now }]] },
            else: '$activeEvents',
          },
        },
        expiresAt,
      },
    },
    {
      $unset: 'activeEvents',
    },
  ];

  const col = getBucketsCollection();
  let result;
  try {
    result = await col.findOneAndUpdate({ _id: bucketId }, pipeline, {
      upsert: true,
      returnDocument: 'after',
    });
  } catch (error) {
    // Handle concurrent first-time upsert collision on _id by retrying once
    if (error?.code === 11000) {
      result = await col.findOneAndUpdate({ _id: bucketId }, pipeline, {
        upsert: true,
        returnDocument: 'after',
      });
    } else {
      throw error;
    }
  }

  const doc = result?.value ?? result;
  const activeList = Array.isArray(doc?.events) ? doc.events : [];
  const consumed = activeList.some((ev) => ev?.id === tokenId);

  if (!consumed) {
    const sorted = toSortedEvents(activeList, cutoff.getTime());
    return evaluateEvents(sorted, rule, nowMs);
  }

  return {
    allowed: true,
    eventId: `${bucketId}${EVENT_ID_SEPARATOR}${tokenId}`,
    remaining: Math.max(0, rule.max - activeList.length),
  };
};

export const refundUsage = async (eventId) => {
  if (!eventId) return;
  try {
    if (typeof eventId === 'string' && eventId.includes(EVENT_ID_SEPARATOR)) {
      const splitIdx = eventId.lastIndexOf(EVENT_ID_SEPARATOR);
      const bucketId = eventId.slice(0, splitIdx);
      const tokenId = eventId.slice(splitIdx + EVENT_ID_SEPARATOR.length);
      await getBucketsCollection().updateOne(
        { _id: bucketId },
        { $pull: { events: { id: tokenId } } }
      );
      return;
    }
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
