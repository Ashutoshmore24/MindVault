import mongoose from 'mongoose';
import User from '../models/User.js';
import Note from '../models/Note.js';
import AuthToken from '../models/AuthToken.js';
import UsageEvent from '../models/UsageEvent.js';
import { deleteCloudinaryImage } from '../config/cloudinary.js';
import { removeNoteFromIndex } from '../config/elasticsearch.js';
import { removeAllUserChunks } from './ragSync.js';

export const DELETION_GRACE_DAYS = 5;
export const DELETION_GRACE_MS = DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000;

export const permanentlyDeleteUser = async (userId) => {
  const user = await User.findById(userId);
  if (!user) return false;

  const userNotes = await Note.find({ user: user._id }).select('_id attachments').lean();
  const attachmentPublicIds = userNotes.flatMap((note) =>
    (note.attachments || []).map((att) => att.publicId).filter(Boolean)
  );
  if (user.avatarPublicId) {
    attachmentPublicIds.push(user.avatarPublicId);
  }

  await Promise.all([
    ...attachmentPublicIds.map((publicId) => deleteCloudinaryImage(publicId)),
    ...userNotes.map((note) => removeNoteFromIndex(note._id)),
    removeAllUserChunks(user._id),
  ]);

  await Note.deleteMany({ user: user._id });
  await AuthToken.deleteMany({ userId: user._id });
  await UsageEvent.deleteMany({ userKey: user._id.toString() });

  // Clean up any active Mongo-backed sessions belonging to this user
  try {
    const sessionsCol = mongoose.connection.collection('sessions');
    await sessionsCol.deleteMany({
      session: { $regex: user._id.toString() },
    });
  } catch {
    // Non-fatal if session collection does not exist yet
  }

  await User.findByIdAndDelete(user._id);
  return true;
};

export const purgeExpiredDeletionAccounts = async () => {
  const expiredUsers = await User.find({
    deleteAfter: { $ne: null, $lte: new Date() },
  }).select('_id');

  let purged = 0;
  for (const user of expiredUsers) {
    try {
      const deleted = await permanentlyDeleteUser(user._id);
      if (deleted) purged += 1;
    } catch (error) {
      console.error(`Failed to purge expired account (${user._id}):`, error.message);
    }
  }
  return purged;
};

/**
 * Checks scheduled deletion status when a user signs in:
 * - If past the 5-day buffer: permanently deletes account and returns { expired: true }.
 * - If inside the 5-day buffer: cancels scheduled deletion and returns { cancelled: true }.
 * - Otherwise: returns { cancelled: false, expired: false }.
 */
export const handlePendingDeletionOnLogin = async (user) => {
  if (!user?.deleteAfter) {
    return { cancelled: false, expired: false };
  }

  if (new Date(user.deleteAfter).getTime() <= Date.now()) {
    await permanentlyDeleteUser(user._id);
    return { cancelled: false, expired: true };
  }

  user.deletionScheduledAt = null;
  user.deleteAfter = null;
  await user.save();
  return { cancelled: true, expired: false };
};
