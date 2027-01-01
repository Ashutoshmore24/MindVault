import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import notesRoutes from './routes/notesRoutes.js';
import connectDB from './config/db.js';
import {
  ensureNotesIndex,
  isElasticsearchConfigured,
  reindexAllNotes,
} from './config/elasticsearch.js';
import { purgeExpiredDeletionAccounts } from './utils/accountCleanup.js';
import { isEmbeddingConfigured } from './utils/embed.js';
import { syncPolicyChunks } from './utils/privacyPolicyRag.js';
import { getRagWorkerConfig, processPendingRagJobs } from './utils/ragSync.js';
import rateLimiter from './middleware/rateLimiter.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

import MongoStore from 'connect-mongo';
import passport from 'passport';
import session from 'express-session';
import authRoutes from './routes/authRoutes.js';
import './auth/google.js';


dotenv.config();

const app = express();

// Trust Render's reverse proxy
app.set('trust proxy', 1);

const PORT = process.env.PORT || 5000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FRONTEND_DIST_DIR = path.join(__dirname, '../../frontend/dist');
const FRONTEND_PUBLIC_DIR = path.join(__dirname, '../../frontend/public');

const resolveSeoFile = (filename) => {
  const distFile = path.join(FRONTEND_DIST_DIR, filename);
  return fs.existsSync(distFile) ? distFile : path.join(FRONTEND_PUBLIC_DIR, filename);
};

// Serve crawler files BEFORE cors, session, passport, body parsers, rateLimiter, or SPA catch-all
app.get('/robots.txt', (_req, res) => {
  res.status(200).sendFile(resolveSeoFile('robots.txt'), {
    headers: {
      'Content-Type': 'text/plain; charset=UTF-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
});

app.get('/sitemap.xml', (_req, res) => {
  res.status(200).sendFile(resolveSeoFile('sitemap.xml'), {
    headers: {
      'Content-Type': 'application/xml; charset=UTF-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
});

// middlewares
if (process.env.NODE_ENV !== 'production') {
  app.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true
  }))
}

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGO_URL,
    collectionName: 'sessions', // Creates a new clean collection in notes_db
    ttl: 14 * 24 * 60 * 60 // Sessions expire automatically after 14 days
  }),
  cookie: {
    secure: process.env.NODE_ENV === 'production', // Use secure cookies in production
    httpOnly: true, // Prevents XSS scripts from reading the cookie
    sameSite: 'lax' // Protect against CSRF in all environments
  }
}));

app.use(passport.initialize());
app.use(passport.session());

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(['/api', '/auth'], (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});
app.use(['/api', '/auth'], rateLimiter);

app.use('/api/notes', notesRoutes);
app.use('/auth', authRoutes);

if (process.env.NODE_ENV === 'production') {
  app.get('/login', (_req, res) => {
    const loginHtml = path.join(FRONTEND_DIST_DIR, 'login/index.html');
    res.sendFile(fs.existsSync(loginHtml) ? loginHtml : path.join(FRONTEND_DIST_DIR, 'index.html'));
  });

  app.get('/privacy', (_req, res) => {
    res.sendFile(path.join(FRONTEND_DIST_DIR, 'privacy/index.html'));
  });

  app.use(express.static(FRONTEND_DIST_DIR));

  const PUBLIC_HTML_PATHS = new Set(['/', '/login', '/privacy']);
  const NOINDEX_PREFIXES = [
    '/profile',
    '/archive',
    '/ask',
    '/trash',
    '/create',
    '/notes',
    '/verify-email',
    '/forgot-password',
    '/reset-password',
  ];

  app.get('*', (req, res) => {
    const cleanPath = req.path.replace(/\/+$/, '') || '/';
    const isExplicitNoindex = NOINDEX_PREFIXES.some(
      (prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`)
    );
    if (isExplicitNoindex || !PUBLIC_HTML_PATHS.has(cleanPath)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    res.sendFile(path.join(FRONTEND_DIST_DIR, 'index.html'));
  });

}


const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000; // Every 6 hours

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });

  // Clean up accounts past their 5-day deletion grace period
  purgeExpiredDeletionAccounts()
    .then((count) => {
      if (count > 0) console.log(`Purged ${count} expired account(s) past 5-day grace period.`);
    })
    .catch((err) => console.warn('Expired account cleanup skipped:', err.message));

  const purgeTimer = setInterval(() => {
    purgeExpiredDeletionAccounts().catch((err) =>
      console.warn('Scheduled account cleanup failed:', err.message)
    );
  }, PURGE_INTERVAL_MS);
  purgeTimer.unref?.();

  if (isElasticsearchConfigured()) {
    ensureNotesIndex()
      .then((ready) => (ready ? reindexAllNotes({ force: false }) : 0))
      .then((count) =>
        console.log(
          count > 0
            ? `Elasticsearch index ready (${count} note(s) synced).`
            : 'Elasticsearch index already up to date.'
        )
      )
      .catch((err) => console.warn('Elasticsearch startup sync skipped:', err.message));
  }

  if (isEmbeddingConfigured()) {
    syncPolicyChunks({ waitForBudget: true, maxRetries: 3 })
      .then((res) => {
        if (res.embeddedCount > 0) {
          console.log(`Privacy Policy chunks synced (${res.embeddedCount} section(s) embedded).`);
        }
      })
      .catch((err) => console.warn('Privacy Policy chunk sync skipped:', err.message));

    const { workerIntervalMs } = getRagWorkerConfig();
    processPendingRagJobs().catch((err) =>
      console.warn('Initial RAG sync tick skipped:', err.message)
    );
    const ragTimer = setInterval(() => {
      processPendingRagJobs().catch((err) =>
        console.warn('Scheduled RAG sync tick failed:', err.message)
      );
    }, workerIntervalMs);
    ragTimer.unref?.();
  }
}).catch((err) => {
  console.error('Failed to start server due to DB connection error:', err);
});
