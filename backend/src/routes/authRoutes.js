import express from "express";
import passport from "passport";
import {
  getProviders,
  oauthCallback,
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
  logoutUser,
} from '../controllers/auth.controller.js';
import { isGitHubAuthConfigured, isGoogleAuthConfigured } from '../auth/google.js';
import { ensureAuthenticated } from '../middleware/auth.js';
import authRateLimiter from '../middleware/authRateLimiter.js';
import { uploadSingleImage } from '../middleware/upload.js';

const router = express.Router();

const getClientLoginUrl = (errorCode) => {
  const base = process.env.CLIENT_URL ? process.env.CLIENT_URL.replace(/\/$/, '') : '';
  return errorCode ? `${base}/login?error=${encodeURIComponent(errorCode)}` : `${base}/login`;
};

// Auth provider availability
router.get('/providers', getProviders);

// Email + Password auth (protected with strict per-IP auth rate limiter)
router.post('/signup', authRateLimiter, signupWithEmail);
router.post('/login', authRateLimiter, loginWithEmail);
router.post('/verify-email', authRateLimiter, verifyEmail);
router.post('/resend-verification', authRateLimiter, resendVerificationEmail);
router.post('/forgot-password', authRateLimiter, forgotPassword);
router.post('/reset-password', authRateLimiter, resetPassword);

// Google OAuth
router.get('/google', (req, res, next) => {
  if (!isGoogleAuthConfigured()) {
    return res.redirect(getClientLoginUrl('google_not_configured'));
  }
  return passport.authenticate('google', {
    scope: ['profile', 'email'],
    prompt: 'select_account',
  })(req, res, next);
});

router.get(
  '/google/callback',
  (req, res, next) => {
    if (!isGoogleAuthConfigured()) {
      return res.redirect(getClientLoginUrl('google_not_configured'));
    }
    return passport.authenticate('google', {
      failureRedirect: getClientLoginUrl('oauth_failed'),
    })(req, res, next);
  },
  oauthCallback
);

// GitHub OAuth
router.get('/github', (req, res, next) => {
  if (!isGitHubAuthConfigured()) {
    return res.redirect(getClientLoginUrl('github_not_configured'));
  }
  return passport.authenticate('github', { scope: ['user:email'] })(req, res, next);
});

router.get(
  '/github/callback',
  (req, res, next) => {
    if (!isGitHubAuthConfigured()) {
      return res.redirect(getClientLoginUrl('github_not_configured'));
    }
    return passport.authenticate('github', {
      failureRedirect: getClientLoginUrl('oauth_failed'),
    })(req, res, next);
  },
  oauthCallback
);

// Profile & Privacy Controls
router.get('/profile', getProfile);
router.put('/profile', ensureAuthenticated, updateProfile);
router.put('/password', ensureAuthenticated, updatePassword);
router.put('/avatar', ensureAuthenticated, uploadSingleImage('avatar'), updateAvatar);
router.get('/export', ensureAuthenticated, exportUserData);
router.delete('/account', ensureAuthenticated, deleteAccount);

router.get('/logout', logoutUser);

export default router;
