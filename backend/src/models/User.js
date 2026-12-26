import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
    googleId: {
        type: String,
        unique: true,
        sparse: true
    },
    githubId: {
        type: String,
        unique: true,
        sparse: true
    },
    primaryEmail: {
        type: String,
        unique: true,
        sparse: true,
        lowercase: true,
        trim: true
    },
    passwordHash: {
        type: String,
        select: false
    },
    hasPassword: {
        type: Boolean,
        default: false
    },
    isEmailVerified: {
        type: Boolean,
        default: false
    },
    emailVerifiedAt: {
        type: Date,
        default: null
    },
    displayName: {
        type: String,
        required: true,
        trim: true
    },
    email: [{
        type: String,
        default: ""
    }],
    avatar: [{
        type: String,
        default: ""
    }],
    avatarPublicId: {
        type: String,
        default: ""
    },
    deletionScheduledAt: {
        type: Date,
        default: null
    },
    deleteAfter: {
        type: Date,
        default: null
    }
}, { timestamps: true });

userSchema.index({ deleteAfter: 1 }, { sparse: true });

const User = mongoose.model("User", userSchema);

export default User;
