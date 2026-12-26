import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as LocalStrategy } from 'passport-local';
import bcrypt from 'bcryptjs';
import passport from 'passport';
import dotenv from 'dotenv';
import User from '../models/User.js';

dotenv.config();

export const isGoogleAuthConfigured = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());

export const isGitHubAuthConfigured = () =>
  Boolean(process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim());

const normalizeEmail = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const findOrLinkOAuthUser = async ({ providerField, providerId, displayName, email, avatar }) => {
  let user = await User.findOne({ [providerField]: providerId });
  if (user) {
    if (!user.isEmailVerified) {
      user.isEmailVerified = true;
      user.emailVerifiedAt = new Date();
      await user.save();
    }
    return user;
  }

  const normalized = normalizeEmail(email);
  if (normalized) {
    user = await User.findOne({
      $or: [{ primaryEmail: normalized }, { email: normalized }],
    }).select('+passwordHash');
    if (user) {
      // Prevent pre-hijacking: if an attacker registered this email with an unverified
      // password before the real owner signed in via verified OAuth, clear that password.
      if (!user.isEmailVerified && user.hasPassword) {
        user.passwordHash = undefined;
        user.hasPassword = false;
      }
      user[providerField] = providerId;
      user.isEmailVerified = true;
      if (!user.emailVerifiedAt) user.emailVerifiedAt = new Date();
      if (!user.primaryEmail) user.primaryEmail = normalized;
      if ((!user.avatar || user.avatar.every((a) => !a)) && avatar) {
        user.avatar = [avatar];
      }
      await user.save();
      return user;
    }
  }

  const newUserData = {
    [providerField]: providerId,
    displayName: (displayName || 'MindVault User').trim(),
    email: normalized ? [normalized] : [],
    avatar: avatar ? [avatar] : [],
    isEmailVerified: true,
    emailVerifiedAt: new Date(),
  };
  if (normalized) {
    newUserData.primaryEmail = normalized;
  }

  return User.create(newUserData);
};

// Local email + password strategy
passport.use(
  new LocalStrategy(
    { usernameField: 'email', passwordField: 'password' },
    async (email, password, done) => {
      try {
        const normalized = normalizeEmail(email);
        if (!normalized || !password) {
          return done(null, false, { message: 'Invalid email or password.' });
        }

        const user = await User.findOne({
          $or: [{ primaryEmail: normalized }, { email: normalized }],
        }).select('+passwordHash');

        if (!user || !user.passwordHash) {
          return done(null, false, { message: 'Invalid email or password.' });
        }

        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
          return done(null, false, { message: 'Invalid email or password.' });
        }

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  )
);

// Google OAuth 2.0 strategy
if (isGoogleAuthConfigured()) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.CALLBACK_URL || 'http://localhost:5000/auth/google/callback',
      },
      async (_accessToken, _refreshToken, profile, cb) => {
        try {
          const user = await findOrLinkOAuthUser({
            providerField: 'googleId',
            providerId: profile.id,
            displayName: profile.displayName,
            email: profile._json?.email || profile.emails?.[0]?.value || '',
            avatar: profile._json?.picture || profile.photos?.[0]?.value || '',
          });
          return cb(null, user);
        } catch (error) {
          return cb(error, null);
        }
      }
    )
  );
}

// GitHub OAuth 2.0 strategy
if (isGitHubAuthConfigured()) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL:
          process.env.GITHUB_CALLBACK_URL || 'http://localhost:5000/auth/github/callback',
        scope: ['user:email'],
      },
      async (_accessToken, _refreshToken, profile, cb) => {
        try {
          const primaryEmailEntry =
            profile.emails?.find((item) => item.primary)?.value ||
            profile.emails?.[0]?.value ||
            profile._json?.email ||
            '';

          const user = await findOrLinkOAuthUser({
            providerField: 'githubId',
            providerId: profile.id,
            displayName: profile.displayName || profile.username || 'GitHub User',
            email: primaryEmailEntry,
            avatar: profile.photos?.[0]?.value || profile._json?.avatar_url || '',
          });
          return cb(null, user);
        } catch (error) {
          return cb(error, null);
        }
      }
    )
  );
}

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});
