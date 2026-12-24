import User from '../models/User.js';
import {
    deleteCloudinaryImage,
    isCloudinaryConfigured,
    uploadImageBuffer,
} from '../config/cloudinary.js';

const formatUserResponse = (user) => ({
    id: user._id,
    name: user.displayName,
    email: user.email,
    avatar: user.avatar,
    createdAt: user.createdAt,
});

// Handles the successful redirect back to your Vite React frontend
const googleAuthCallback = (req, res) => {
    req.session.save((err) => {
        if (err) {
            console.error("Session save error:", err);
            const redirectUrl = process.env.CLIENT_URL ? `${process.env.CLIENT_URL.replace(/\/$/, '')}/login` : '/login';
            return res.redirect(redirectUrl);
        }
        const redirectUrl = process.env.CLIENT_URL ? process.env.CLIENT_URL : '/';
        res.redirect(redirectUrl); 
    });
};

// Protects endpoints and exposes the logged-in user details to React
const getProfile = (req, res) => {
    if (req.isAuthenticated()) {
        res.status(200).json({
            authenticated: true,
            user: formatUserResponse(req.user)
        });
    } else {
        res.status(401).json({ 
            authenticated: false, 
            message: "Not authorized" 
        });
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
            { new: true }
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

// Safely terminates the Passport session (Modern Async Callback style)
const googleAuthLogout = (req, res, next) => {
    req.logout((err) => {
        if (err) { 
            return next(err); 
        }

        req.session.destroy((sessionErr) => {
            if (sessionErr) return next(sessionErr);
            res.clearCookie('connect.sid'); 
            
            res.status(200).json({ message: "Logged out successfully" });
        });
    });
};


export { googleAuthCallback, getProfile, updateAvatar, googleAuthLogout };