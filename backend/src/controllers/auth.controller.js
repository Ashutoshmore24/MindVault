import bcrypt from 'bcryptjs';
import passport from 'passport';
import User from '../models/User.js';
import Note from '../models/Note.js';
import {
    deleteCloudinaryImage,
    isCloudinaryConfigured,
    uploadImageBuffer,
} from '../config/cloudinary.js';
import { isGitHubAuthConfigured, isGoogleAuthConfigured } from '../auth/google.js';
import {
    DELETION_GRACE_DAYS,
    DELETION_GRACE_MS,
    handlePendingDeletionOnLogin,
} from '../utils/accountCleanup.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

const normalizeEmail = (value) =>
    typeof value === 'string' ? value.trim().toLowerCase() : '';

const formatUserResponse = (user) => {
    const providers = [];
    if (user.googleId) providers.push('google');
    if (user.githubId) providers.push('github');
    if (user.hasPassword) providers.push('local');

    return {
        id: user._id,
        name: user.displayName,
        email: user.primaryEmail || (Array.isArray(user.email) ? user.email[0] : user.email) || '',
        avatar: user.avatar,
        createdAt: user.createdAt,
        hasPassword: Boolean(user.hasPassword),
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

        return req.session.save((err) => {
            if (err) {
                console.error("Session save error:", err);
                return res.redirect(`${baseClientUrl}/login?error=session_failed`);
            }
            const target = cancelled ? `${baseClientUrl || ''}/?notice=deletion_cancelled` : (baseClientUrl || '/');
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
            avatar: [],
        });

        await establishSession(req, newUser);
        return res.status(201).json({ user: formatUserResponse(newUser) });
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

        try {
            const { cancelled, expired } = await handlePendingDeletionOnLogin(user);
            if (expired) {
                return res.status(410).json({
                    message: 'This account has been permanently deleted after the 5-day grace period.',
                });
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

// Exposes the logged-in user details to React
const getProfile = (req, res) => {
    if (req.isAuthenticated()) {
        return res.status(200).json({
            authenticated: true,
            user: formatUserResponse(req.user),
        });
    }
    return res.status(401).json({
        authenticated: false,
        message: "Not authorized",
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
    try {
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

        user.passwordHash = await bcrypt.hash(newPassword, 12);
        user.hasPassword = true;
        await user.save();

        return res.status(200).json({
            message: 'Password updated successfully.',
            user: formatUserResponse(user),
        });
    } catch (error) {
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
    try {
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
            await deleteCloudinaryImage(uploaded.publicId);
            return res.status(404).json({ message: "User not found." });
        }

        if (oldPublicId && oldPublicId !== uploaded.publicId) {
            await deleteCloudinaryImage(oldPublicId);
        }

        return res.status(200).json({ user: formatUserResponse(updatedUser) });
    } catch (error) {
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
        const notes = await Note.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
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
    try {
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

        const now = new Date();
        const deleteAfter = new Date(now.getTime() + DELETION_GRACE_MS);

        user.deletionScheduledAt = now;
        user.deleteAfter = deleteAfter;
        await user.save();

        await destroySession(req, res);
        return res.status(200).json({
            message: `Your account is scheduled for permanent deletion in ${DELETION_GRACE_DAYS} days. Sign back in before then to cancel.`,
            deletionScheduledAt: now.toISOString(),
            deleteAfter: deleteAfter.toISOString(),
            graceDays: DELETION_GRACE_DAYS,
        });
    } catch (error) {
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
    getProfile,
    updateProfile,
    updatePassword,
    updateAvatar,
    exportUserData,
    deleteAccount,
    logoutUser as googleAuthLogout,
    logoutUser,
};
