import mongoose from 'mongoose';

const usageEventSchema = new mongoose.Schema(
  {
    userKey: {
      type: String,
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: [
        'verify_email',
        'forgot_password',
        'password_change',
        'account_delete',
        'avatar_upload',
        'note_image_upload',
        'ai_request',
        'rag_ask',
        'smart_search',
      ],
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// Automatically expire events after their rolling 24-hour window
usageEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
usageEventSchema.index({ userKey: 1, action: 1, createdAt: -1 });

const UsageEvent = mongoose.model('UsageEvent', usageEventSchema);

export default UsageEvent;
