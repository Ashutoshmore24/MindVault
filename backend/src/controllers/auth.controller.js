import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import passport from 'passport';
import User from '../models/User.js';
import Note from '../models/Note.js';
import AuthToken from '../models/AuthToken.js';
import {
    deleteCloudinaryImage,
    isCloudinaryConfigured,
    uploadImageBuffer,
} from '../config/cloudinary.js';
import {
    sendDeletionCancelledEmail,
    sendDeletionScheduledEmail,
    sendPasswordChangedEmail,
    sendPasswordResetEmail,
    sendVerificationEmail,
} from '../config/email.js';
import { isGitHubAuthConfigured, isGoogleAuthConfigured } from '../auth/google.js';
import {
    DELETION_GRACE_DAYS,
    DELETION_GRACE_MS,
    handlePendingDeletionOnLogin,
} from '../utils/accountCleanup.js';
import {
    MAX_RESET_FAILED_ATTEMPTS,
    RESET_PASSWORD_TTL_MS,
    VERIFY_EMAIL_TTL_MS,
    consumeAuthToken,
    consumeAuthTokenById,
    findActiveAuthToken,
    issueAuthToken,
    recordFailedTokenAttempt,
} from '../utils/authTokens.js';
import {
    checkAndConsumeUsage,
    checkUsageLimit,
    refundUsage,
    sendLimitExceeded,
} from '../utils/usageLimits.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

const normalizeEmail = (value) =>
    typeof value === 'string' ? value.trim().toLowerCase() : '';

const getClientBaseUrl = () =>
    process.env.CLIENT_URL ? process.env.CLIENT_URL.replace(/\/$/, '') : 'http://localhost:5173';

const getPrimaryEmail = (user) =>
    user.primaryEmail || (Array.isArray(user.email) ? user.email[0] : user.email) || '';

const formatUserResponse = (user) => {
    const providers = [];
    if (user.googleId) providers.push('google');
    if (user.githubId) providers.push('github');
    if (user.hasPassword) providers.push('local');

    return {
        id: user._id,
        name: user.displayName,
        email: getPrimaryEmail(user),
        avatar: user.avatar,
        createdAt: user.createdAt,
        hasPassword: Boolean(user.hasPassword),
        isEmailVerified: Boolean(user.isEmailVerified),
        providers,
    };
};

const establishSession = (req, user) =>
    new Promise((resolve, reject) => {
        req.login(user, (loginErr) => {
            if (loginErr) return reject(loginErr);
            req.session.save((saveErr) => {
                if (saveErr) return reject(saveErr);
                resolve();
            });
        });
    });

const destroySession = (req, res) =>
    new Promise((resolve, reject) => {
        req.logout((logoutErr) => {
            if (logoutErr) return reject(logoutErr);
            req.session.destroy((sessionErr) => {
                if (sessionErr) return reject(sessionErr);
                res.clearCookie('connect.sid');
                resolve();
            });
        });
    });

const revokeUserSessions = async (userId) => {
    try {
        const sessionsCol = mongoose.connection.collection('sessions');
        await sessionsCol.deleteMany({
            session: { $regex: userId.toString() },
        });
    } catch (error) {
        console.warn('Could not revoke user sessions:', error.message);
    }
};

const getProviders = (_req, res) => {
    res.status(200).json({
        google: isGoogleAuthConfigured(),
        github: isGitHubAuthConfigured(),
        local: true,
    });
};

// Handles the successful OAuth redirect back to the React frontend (Google & GitHub)
const oauthCallback = async (req, res) => {
    const baseClientUrl = process.env.CLIENT_URL
        ? process.env.CLIENT_URL.replace(/\/$/, '')
        : '';

    try {
        const { cancelled, expired } = await handlePendingDeletionOnLogin(req.user);
        if (expired) {
            await destroySession(req, res).catch(() => {});
            return res.redirect(`${baseClientUrl}/login?error=account_deleted`);
        }

        if (cancelled) {
            const email = getPrimaryEmail(req.user);
            if (email) {
                sendDeletionCancelledEmail({ to: email, name: req.user.displayName }).catch((err) =>
                    console.warn('Deletion cancellation email skipped:', err.message)
                );
            }
        }

        return req.session.save((err) => {
            if (err) {
                console.error("Session save error:", err);
                return res.redirect(`${baseClientUrl}/login?error=session_failed`);
            }
            const target = cancelled
                ? `${baseClientUrl || ''}/?notice=deletion_cancelled`
                : (baseClientUrl || '/');
            return res.redirect(target);
        });
    } catch (error) {
        console.error('OAuth callback error:', error);
        return res.redirect(`${baseClientUrl}/login?error=oauth_failed`);
    }
};

const signupWithEmail = async (req, res) => {
    try {
        const displayName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
        const email = normalizeEmail(req.body.email);
        const password = typeof req.body.password === 'string' ? req.body.password : '';

        if (displayName.length < 2 || displayName.length > 60) {
            return res.status(400).json({ message: 'Name must be between 2 and 60 characters.' });
        }
        if (!EMAIL_REGEX.test(email)) {
            return res.status(400).json({ message: 'Please enter a valid email address.' });
        }
        if (password.length < MIN_PASSWORD_LENGTH) {
            return res.status(400).json({
                message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
            });
        }

        const existingUser = await User.findOne({
            $or: [{ primaryEmail: email }, { email }],
        });
        if (existingUser) {
            return res.status(409).json({
                message: 'An account with this email already exists. Please sign in instead.',
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const newUser = await User.create({
            displayName,
            primaryEmail: email,
            email: [email],
            passwordHash,
            hasPassword: true,
            isEmailVerified: false,
            avatar: [],
        });

        const verifyUsage = await checkAndConsumeUsage({
            userId: newUser._id,
            action: 'verify_email',
        });

        const rawToken = await issueAuthToken({
            userId: newUser._id,
            purpose: 'verify_email',
            ttlMs: VERIFY_EMAIL_TTL_MS,
        });
        const verifyUrl = `${getClientBaseUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;

        try {
            await sendVerificationEmail({ to: email, name: displayName, verifyUrl });
        } catch (emailError) {
            await refundUsage(verifyUsage.eventId);
            console.error('Verification email error on signup:', emailError.message);
            return res.status(201).json({
                requiresVerification: true,
                email,
                emailSent: false,
                message:
                    'Account created, but we could not send the verification email yet. Please click "Resend verification email" after email delivery is configured.',
            });
        }

        return res.status(201).json({
            requiresVerification: true,
            email,
            emailSent: true,
            message:
                'Account created! Please check your inbox and verify your email before signing in.',
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: 'An account with this email already exists. Please sign in instead.',
            });
        }
        console.error('Signup error:', error);
        return res.status(500).json({ message: 'Failed to create account.' });
    }
};

const loginWithEmail = (req, res, next) => {
    passport.authenticate('local', async (err, user, info) => {
        if (err) return next(err);
        if (!user) {
            return res.status(401).json({
                message: info?.message || 'Invalid email or password.',
            });
        }

        // Strict policy: block email/password sign-in until email verification is completed
        if (!user.isEmailVerified) {
            return res.status(403).json({
                requiresVerification: true,
                email: getPrimaryEmail(user),
                message: 'Please verify your email address before signing in. Check your inbox for the verification link.',
            });
        }

        try {
            const { cancelled, expired } = await handlePendingDeletionOnLogin(user);
            if (expired) {
                return res.status(410).json({
                    message: 'This account has been permanently deleted after the 5-day grace period.',
                });
            }

            if (cancelled) {
                const email = getPrimaryEmail(user);
                if (email) {
                    sendDeletionCancelledEmail({ to: email, name: user.displayName }).catch((mailErr) =>
                        console.warn('Deletion cancellation email skipped:', mailErr.message)
                    );
                }
            }

            await establishSession(req, user);
            return res.status(200).json({
                user: formatUserResponse(user),
                deletionCancelled: cancelled,
            });
        } catch (sessionError) {
            console.error('Login session error:', sessionError);
            return res.status(500).json({ message: 'Failed to start session.' });
        }
    })(req, res, next);
};

const verifyEmail = async (req, res) => {
    try {
        const rawToken =
            typeof req.body?.token === 'string'
                ? req.body.token
                : typeof req.query?.token === 'string'
                  ? req.query.token
                  : '';

        if (!rawToken.trim()) {
            return res.status(400).json({ message: 'Verification token is missing.' });
        }

        const userId = await consumeAuthToken({
            rawToken,
            purpose: 'verify_email',
        });
        if (!userId) {
            return res.status(400).json({
                message: 'This verification link is invalid or has expired. Please request a new one.',
            });
        }

        const user = await User.findByIdAndUpdate(
            userId,
            { isEmailVerified: true, emailVerifiedAt: new Date() },
            { returnDocument: 'after' }
        );
        if (!user) {
            return res.status(404).json({ message: 'Account not found.' });
        }

        return res.status(200).json({
            verified: true,
            message: 'Email verified successfully! You can now sign in to MindVault.',
        });
    } catch (error) {
        console.error('Email verification error:', error);
        return res.status(500).json({ message: 'Failed to verify email.' });
    }
};

const resendVerificationEmail = async (req, res) => {
    const neutralMessage =
        'If an unverified account exists for that email, a new verification link has been sent.';
    let usageEventId = null;

    try {
        const email = normalizeEmail(req.body?.email);
        if (!EMAIL_REGEX.test(email)) {
            return res.status(400).json({ message: 'Please enter a valid email address.' });
        }

        const user = await User.findOne({
            $or: [{ primaryEmail: email }, { email }],
        });

        if (!user || user.isEmailVerified) {
            return res.status(200).json({ message: neutralMessage });
        }

        const usage = await checkAndConsumeUsage({
            userId: user._id,
            action: 'verify_email',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        const rawToken = await issueAuthToken({
            userId: user._id,
            purpose: 'verify_email',
            ttlMs: VERIFY_EMAIL_TTL_MS,
        });
        const verifyUrl = `${getClientBaseUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;

        await sendVerificationEmail({
            to: getPrimaryEmail(user) || email,
            name: user.displayName,
            verifyUrl,
        });

        return res.status(200).json({ message: neutralMessage });
    } catch (error) {
        await refundUsage(usageEventId);
        console.error('Resend verification error:', error.message);
        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : 'Failed to send verification email.',
        });
    }
};

const forgotPassword = async (req, res) => {
    const neutralMessage =
        'If an account exists for that email, a password reset link has been sent.';
    let usageEventId = null;

    try {
        const email = normalizeEmail(req.body?.email);
        if (!EMAIL_REGEX.test(email)) {
            return res.status(400).json({ message: 'Please enter a valid email address.' });
        }

        const user = await User.findOne({
            $or: [{ primaryEmail: email }, { email }],
        });

        if (!user) {
            return res.status(200).json({ message: neutralMessage });
        }

        const usage = await checkAndConsumeUsage({
            userId: user._id,
            action: 'forgot_password',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        const rawToken = await issueAuthToken({
            userId: user._id,
            purpose: 'reset_password',
            ttlMs: RESET_PASSWORD_TTL_MS,
        });
        const resetUrl = `${getClientBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;

        await sendPasswordResetEmail({
            to: getPrimaryEmail(user) || email,
            name: user.displayName,
            resetUrl,
        });

        return res.status(200).json({ message: neutralMessage });
    } catch (error) {
        await refundUsage(usageEventId);
        console.error('Forgot password error:', error.message);
        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : 'Failed to send password reset email.',
        });
    }
};

const resetPassword = async (req, res) => {
    try {
        const rawToken = typeof req.body?.token === 'string' ? req.body.token : '';
        const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
        const hasConfirmField = req.body?.confirmPassword !== undefined;
        const confirmPassword =
            typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

        if (!rawToken.trim()) {
            return res.status(400).json({ message: 'Reset token is missing.' });
        }

        const tokenDoc = await findActiveAuthToken({
            rawToken,
            purpose: 'reset_password',
        });
        if (!tokenDoc) {
            return res.status(400).json({
                message: 'This password reset link is invalid or has expired. Please request a new one.',
            });
        }

        if ((tokenDoc.failedAttempts || 0) >= MAX_RESET_FAILED_ATTEMPTS) {
            await AuthToken.deleteOne({ _id: tokenDoc._id });
            return res.status(429).json({
                message: `This password reset link has been invalidated after ${MAX_RESET_FAILED_ATTEMPTS} failed attempts. Please request a new one.`,
            });
        }

        let validationError = null;
        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            validationError = `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
        } else if (hasConfirmField && newPassword !== confirmPassword) {
            validationError = 'Passwords do not match.';
        }

        if (validationError) {
            const attempt = await recordFailedTokenAttempt(tokenDoc._id, MAX_RESET_FAILED_ATTEMPTS);
            if (attempt.locked) {
                return res.status(429).json({
                    message: `Too many failed attempts (${MAX_RESET_FAILED_ATTEMPTS}/${MAX_RESET_FAILED_ATTEMPTS}). This password reset link has been invalidated. Please request a new one.`,
                    remainingAttempts: 0,
                });
            }
            return res.status(400).json({
                message: `${validationError} (${attempt.remainingAttempts} attempt${attempt.remainingAttempts === 1 ? '' : 's'} remaining for this link.)`,
                remainingAttempts: attempt.remainingAttempts,
            });
        }

        const userId = await consumeAuthTokenById(tokenDoc._id, MAX_RESET_FAILED_ATTEMPTS);
        if (!userId) {
            return res.status(400).json({
                message: 'This password reset link is invalid or has expired. Please request a new one.',
            });
        }

        const user = await User.findById(userId).select('+passwordHash');
        if (!user) {
            return res.status(404).json({ message: 'Account not found.' });
        }

        user.passwordHash = await bcrypt.hash(newPassword, 12);
        user.hasPassword = true;
        // Completing an emailed reset link also proves email ownership
        if (!user.isEmailVerified) {
            user.isEmailVerified = true;
            user.emailVerifiedAt = new Date();
        }
        await user.save();

        // Remove any other unused auth tokens and revoke all active sessions for security
        await AuthToken.deleteMany({ userId: user._id, purpose: 'reset_password' });
        await revokeUserSessions(user._id);

        const email = getPrimaryEmail(user);
        if (email) {
            sendPasswordChangedEmail({ to: email, name: user.displayName }).catch((err) =>
                console.warn('Password changed alert email skipped:', err.message)
            );
        }

        return res.status(200).json({
            message: 'Password reset successfully! Please sign in with your new password.',
        });
    } catch (error) {
        console.error('Reset password error:', error);
        return res.status(500).json({ message: 'Failed to reset password.' });
    }
};

// Exposes the logged-in user details to React
const getProfile = (req, res) => {
    if (req.isAuthenticated()) {
        return res.status(200).json({
            authenticated: true,
            user: formatUserResponse(req.user),
        });
    }
    return res.status(200).json({
        authenticated: false,
        user: null,
    });
};

// Updates basic profile info (display name)
const updateProfile = async (req, res) => {
    try {
        const displayName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
        if (displayName.length < 2 || displayName.length > 60) {
            return res.status(400).json({ message: 'Display name must be between 2 and 60 characters.' });
        }

        const updatedUser = await User.findByIdAndUpdate(
            req.user._id,
            { displayName },
            { returnDocument: 'after' }
        );
        if (!updatedUser) {
            return res.status(404).json({ message: 'User not found.' });
        }

        return res.status(200).json({ user: formatUserResponse(updatedUser) });
    } catch (error) {
        console.error('Error updating profile:', error);
        return res.status(500).json({ message: 'Failed to update profile.' });
    }
};

// Allows password users to change their password or OAuth-only users to add password sign-in
const updatePassword = async (req, res) => {
    let usageEventId = null;
    try {
        const limitStatus = await checkUsageLimit({
            userId: req.user._id,
            action: 'password_change',
        });
        if (!limitStatus.allowed) {
            return sendLimitExceeded(res, limitStatus);
        }

        const currentPassword =
            typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
        const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';

        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            return res.status(400).json({
                message: `New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
            });
        }

        const user = await User.findById(req.user._id).select('+passwordHash');
        if (!user) {
            return res.status(404).json({ message: 'User not found.' });
        }

        if (user.hasPassword && user.passwordHash) {
            if (!currentPassword) {
                return res.status(400).json({ message: 'Please enter your current password.' });
            }
            const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
            if (!isMatch) {
                return res.status(401).json({ message: 'Current password is incorrect.' });
            }
        }

        const usage = await checkAndConsumeUsage({
            userId: req.user._id,
            action: 'password_change',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        user.passwordHash = await bcrypt.hash(newPassword, 12);
        user.hasPassword = true;
        await user.save();

        await revokeUserSessions(user._id);
        await establishSession(req, user);

        const email = getPrimaryEmail(user);
        if (email) {
            sendPasswordChangedEmail({ to: email, name: user.displayName }).catch((err) =>
                console.warn('Password changed alert email skipped:', err.message)
            );
        }

        return res.status(200).json({
            message: 'Password updated successfully.',
            user: formatUserResponse(user),
        });
    } catch (error) {
        await refundUsage(usageEventId);
        console.error('Error updating password:', error);
        return res.status(500).json({ message: 'Failed to update password.' });
    }
};

// Uploads a new profile avatar to Cloudinary and replaces any previous uploaded avatar
const updateAvatar = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: "Please select an image file to upload." });
    }

    if (!isCloudinaryConfigured()) {
        return res.status(503).json({
            message: "Cloudinary is not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
        });
    }

    let uploaded;
    let usageEventId = null;
    try {
        const usage = await checkAndConsumeUsage({
            userId: req.user._id,
            action: 'avatar_upload',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        uploaded = await uploadImageBuffer(req.file.buffer, {
            folder: 'mindvault/avatars',
            transformation: [
                { width: 400, height: 400, crop: 'fill', gravity: 'face', quality: 'auto', fetch_format: 'auto' },
            ],
        });

        const oldPublicId = req.user.avatarPublicId;
        const updatedUser = await User.findByIdAndUpdate(
            req.user._id,
            {
                avatar: [uploaded.url],
                avatarPublicId: uploaded.publicId,
            },
            { returnDocument: 'after' }
        );

        if (!updatedUser) {
            await refundUsage(usageEventId);
            await deleteCloudinaryImage(uploaded.publicId);
            return res.status(404).json({ message: "User not found." });
        }

        if (oldPublicId && oldPublicId !== uploaded.publicId) {
            await deleteCloudinaryImage(oldPublicId);
        }

        return res.status(200).json({ user: formatUserResponse(updatedUser) });
    } catch (error) {
        await refundUsage(usageEventId);
        if (uploaded?.publicId) {
            await deleteCloudinaryImage(uploaded.publicId);
        }
        console.error("Error updating avatar:", error);
        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : "Failed to upload avatar.",
        });
    }
};

// Privacy control: download all user profile & note data as JSON
const exportUserData = async (req, res) => {
    try {
        const rawNotes = await Note.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
        const notes = rawNotes.map((note) => ({
            ...note,
            tags: Array.isArray(note.tags) ? note.tags : [],
        }));
        const payload = {
            exportedAt: new Date().toISOString(),
            profile: formatUserResponse(req.user),
            noteCount: notes.length,
            notes,
        };

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename="mindvault-export.json"');
        return res.status(200).send(JSON.stringify(payload, null, 2));
    } catch (error) {
        console.error('Error exporting user data:', error);
        return res.status(500).json({ message: 'Failed to export account data.' });
    }
};

// Privacy control: schedule account for permanent deletion after a 5-day grace period
const deleteAccount = async (req, res) => {
    let usageEventId = null;
    try {
        const limitStatus = await checkUsageLimit({
            userId: req.user._id,
            action: 'account_delete',
        });
        if (!limitStatus.allowed) {
            return sendLimitExceeded(res, limitStatus);
        }

        const confirm = typeof req.body?.confirm === 'string' ? req.body.confirm.trim() : '';
        if (confirm !== 'DELETE') {
            return res.status(400).json({ message: 'Please type DELETE to confirm account deletion.' });
        }

        const user = await User.findById(req.user._id).select('+passwordHash');
        if (!user) {
            return res.status(404).json({ message: 'User not found.' });
        }

        if (user.hasPassword && user.passwordHash) {
            const password = typeof req.body?.password === 'string' ? req.body.password : '';
            if (!password) {
                return res.status(400).json({ message: 'Please enter your password to confirm deletion.' });
            }
            const isMatch = await bcrypt.compare(password, user.passwordHash);
            if (!isMatch) {
                return res.status(401).json({ message: 'Incorrect password.' });
            }
        }

        const usage = await checkAndConsumeUsage({
            userId: req.user._id,
            action: 'account_delete',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        const now = new Date();
        const deleteAfter = new Date(now.getTime() + DELETION_GRACE_MS);

        user.deletionScheduledAt = now;
        user.deleteAfter = deleteAfter;
        await user.save();

        const email = getPrimaryEmail(user);
        if (email) {
            sendDeletionScheduledEmail({ to: email, name: user.displayName, deleteAfter }).catch((err) =>
                console.warn('Deletion scheduled email skipped:', err.message)
            );
        }

        await destroySession(req, res);
        return res.status(200).json({
            message: `Your account is scheduled for permanent deletion in ${DELETION_GRACE_DAYS} days. Sign back in before then to cancel.`,
            deletionScheduledAt: now.toISOString(),
            deleteAfter: deleteAfter.toISOString(),
            graceDays: DELETION_GRACE_DAYS,
        });
    } catch (error) {
        await refundUsage(usageEventId);
        console.error('Error scheduling account deletion:', error);
        return res.status(500).json({ message: 'Failed to schedule account deletion.' });
    }
};

// Safely terminates the Passport session
const logoutUser = async (req, res, next) => {
    try {
        await destroySession(req, res);
        return res.status(200).json({ message: "Logged out successfully" });
    } catch (error) {
        return next(error);
    }
};

export {
    getProviders,
    oauthCallback,
    oauthCallback as googleAuthCallback,
    signupWithEmail,
    loginWithEmail,
    verifyEmail,
    resendVerificationEmail,
    forgotPassword,
    resetPassword,
    getProfile,
    updateProfile,
    updatePassword,
    updateAvatar,
    exportUserData,
    deleteAccount,
    logoutUser as googleAuthLogout,
    logoutUser,
};
