import mongoose from 'mongoose';

const ragSyncJobSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    noteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Note',
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'failed'],
      default: 'pending',
    },
    expectedHash: {
      type: String,
      default: '',
    },
    attempts: {
      type: Number,
      default: 0,
    },
    lastError: {
      type: String,
      default: '',
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

ragSyncJobSchema.index({ status: 1, nextRetryAt: 1 });

const RagSyncJob = mongoose.model('RagSyncJob', ragSyncJobSchema);

export default RagSyncJob;
