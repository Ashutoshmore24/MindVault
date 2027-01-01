export const SITE_INFO = {
  name: "MindVault",
  tagline: "Capture. Organize. Remember.",
  githubUrl: "https://github.com/Ashutoshmore24/MindVault",
  feedbackUrl:
    "https://docs.google.com/forms/d/e/1FAIpQLSfIcuydLta9A_ul_x99cbdLkujeKpptnpovGOy5jZ0WsGay4A/viewform?usp=publish-editor",
  contactEmail: "ashutoshmore22062006@gmail.com",
};

export const isValidEmailPlaceholderResolved = (email) =>
  typeof email === "string" &&
  email.includes("@") &&
  !email.includes("[") &&
  !email.includes("]");

export const PRIVACY_META = {
  title: "Privacy Policy — MindVault",
  description:
    "Plain-English Privacy Policy explaining what data MindVault collects, how cookies and local storage are used, what third-party services (including Gemini) receive, retention, export, and 5-day account deletion.",
  canonical: "https://mindvault-0kwn.onrender.com/privacy",
  lastUpdated: "December 31, 2026",
  contactEmail: SITE_INFO.contactEmail,
  intro:
    "This Privacy Policy explains, in plain English, what data MindVault actually collects, stores, sends to third-party services, keeps, exports, and deletes. It is written strictly from how the MindVault application works in code—no marketing promises or claims the app does not support.",
};

export const PRIVACY_SECTIONS = [
  {
    id: "overview",
    title: "Overview",
    blocks: [
      {
        type: "p",
        text: "MindVault is a web-based note-taking application with Markdown editing, image attachments, voice-to-note transcription, AI-assisted writing tools, archive and recycle bin organization, and optional typo-tolerant search.",
      },
      {
        type: "p",
        text: "We do not include advertising networks, cross-site tracking pixels, or third-party analytics SDKs in the MindVault frontend, and we do not sell your personal information.",
      },
    ],
  },
  {
    id: "age-requirement",
    title: "Eligibility (18+ Only)",
    blocks: [
      {
        type: "p",
        text: "MindVault is intended strictly for users who are 18 years of age or older. By creating an account or using MindVault, you confirm that you are at least 18 years old. We do not knowingly collect personal information from anyone under 18.",
      },
    ],
  },
  {
    id: "data-collected",
    title: "Data We Collect",
    blocks: [
      {
        type: "p",
        text: "Depending on how you sign in and which features you use, MindVault stores the following data in its MongoDB database:",
      },
      {
        type: "ul",
        items: [
          "Account information: your display name, primary email address (and any linked email array), email verification status and timestamp, profile picture URL (and Cloudinary public ID if uploaded), which sign-in methods are connected (email/password, Google ID, or GitHub ID), and timestamps for account creation, updates, and any scheduled deletion.",
          "Password credentials (email/password accounts only): your password is hashed with bcrypt before storage and excluded from standard API queries. MindVault never stores plaintext passwords.",
          "Notes and attachments: each note's title, Markdown content, tags (up to 5 lowercase tags, 20 characters each), owner user ID, pin/archive/recycle-bin status flags and timestamps, optional AI-generated summary and summary timestamp, and metadata (secure URL and Cloudinary public ID) for attached images.",
          "Vector search embeddings (active notes only): when GEMINI_API_KEY is configured, chunked note text (with title and tags), 512-dimension Gemini Embedding 2 vectors, model ID, content hashes, and pending sync queue jobs (NoteChunk and RagSyncJob) are stored in MongoDB. A daily safety counter document (rag_provider_quota) tracks aggregate embedding usage for 48 hours. Archived, trashed, permanently deleted notes, and purged accounts have their chunks removed.",
          "Authentication tokens: for email verification and password reset requests, MindVault stores only a SHA-256 hash of the token (never the raw token), its purpose, expiration time, and a failed-attempt counter.",
          "Sessions: when you are signed in, server-side session data linking your session cookie to your user ID is stored in the MongoDB sessions collection.",
          "Usage quota records: rolling 24-hour counters (user ID, action name, and timestamps) used to enforce daily limits on verification/reset emails, password changes, account deletion requests, avatar uploads, note image uploads, and AI requests.",
          "Temporary audio uploads (not persisted by MindVault): when you use Voice-to-Note, the audio file (up to 15 MB) is buffered in server memory only while forwarding it for transcription and is not written to disk or saved in MongoDB or Cloudinary.",
        ],
      },
    ],
  },
  {
    id: "how-we-use-data",
    title: "How We Use Your Data",
    blocks: [
      {
        type: "ul",
        items: [
          "Create, verify, and protect your account and keep you signed in.",
          "Store, display, organize (pin, archive, recycle bin), and search your notes.",
          "Run AI features (summarize, fix grammar, suggest title, transcribe audio) only when you explicitly click those actions.",
          "Send transactional emails necessary for account access and security (verification, password reset, password changed, deletion scheduled, deletion cancelled).",
          "Enforce per-user daily usage limits and rate limits to prevent abuse and stay within service quotas.",
          "Let you export your data as JSON or schedule and complete permanent account deletion.",
        ],
      },
    ],
  },
  {
    id: "cookies-and-storage",
    title: "Cookies & Browser Storage",
    blocks: [
      {
        type: "p",
        text: "MindVault uses one essential cookie and small browser storage keys. None of them are used for advertising or third-party tracking.",
      },
      {
        type: "table",
        headers: ["Name", "Type", "Purpose", "Duration & Flags"],
        rows: [
          [
            "connect.sid",
            "HTTP Cookie",
            "Identifies your server-side login session in MongoDB.",
            "Expires after 14 days (or on sign-out). HttpOnly, SameSite=Lax, and Secure in production (HTTPS).",
          ],
          [
            "mindvault-theme",
            "localStorage",
            "Remembers whether you chose light or dark mode.",
            "Stays in your browser until you change it or clear site data.",
          ],
          [
            "mindvault-draft:<userId>:<scope>",
            "localStorage",
            "Autosaves unsaved create and edit note drafts (title, content, tags, timestamp) per user and per note so you can restore or discard them.",
            "Stored only in your browser (never uploaded until you click Save/Create). Cleared automatically on save, discard, sign-out, or account deletion.",
          ],
          [
            "logged-in-toast",
            "sessionStorage",
            'Prevents showing the "Welcome back" toast repeatedly in the same tab.',
            "Cleared when you sign out or close the tab.",
          ],
        ],
      },
    ],
  },
  {
    id: "third-party-services",
    title: "Third-Party Services & What They Receive",
    blocks: [
      {
        type: "p",
        text: "MindVault relies on external services to host data, send emails, store images, search notes, and power AI tools. Below is every third-party integration present in the codebase and the exact data sent to it.",
      },
      {
        type: "table",
        headers: ["Service", "When It Is Used", "Data Sent / Received"],
        rows: [
          [
            "Google Gemini API (@google/genai) — unpaid tier",
            "When you click Summarize Note, Fix Grammar, Suggest Title, transcribe audio with Voice-to-Note, submit a question in Ask Your Notes, or (when GEMINI_API_KEY is configured) index active notes in the background and run Smart search.",
            "MindVault uses Gemini's unpaid tier for both generation and embeddings (gemini-embedding-2, 512 dimensions): Google may use submitted text, audio, retrieved note chunks, queries, and responses to improve its products, and human reviewers may read them. Generation requests set store: false. Text inputs are capped at 40,000 characters (300 characters for title during grammar fix). Summarize sends title and note content; Fix Grammar sends title and content as JSON; Suggest Title sends note content; Voice-to-Note sends the audio buffer (base64 + MIME type, up to 15 MB) to gemini-transcribe-1 on v1beta; Gemini Embedding 2 receives active note text chunks (title, tags, and body), Smart search queries, and Ask questions (archived and trashed notes are not indexed); Ask Your Notes sends your question and up to the top 5 retrieved note chunks, and for follow-up questions also sends recent in-memory chat exchanges (trimmed server-side to ~2,000 tokens and never stored by MindVault) solely to rewrite the question as standalone.",
          ],
          [
            "MongoDB (Mongoose & connect-mongo)",
            "Always (primary database).",
            "Account profile records, hashed passwords, notes and AI summaries, vector embeddings and pending RAG sync jobs (NoteChunk and RagSyncJob), active sessions (14-day TTL), hashed auth tokens (24h / 30m TTL), and rolling 24-hour usage quota records.",
          ],
          [
            "Cloudinary",
            "When you upload a profile picture or attach images to a note.",
            "Profile avatars (resized to 400x400, max 5 MB, folder mindvault/avatars) and note images (max 5 per note, 5 MB each / 15 MB total, folder mindvault/notes). Replacing an avatar, removing an attachment, permanently deleting a note, or purging an account triggers deletion of the asset in Cloudinary.",
          ],
          [
            "Elasticsearch (optional)",
            "When configured on the server, for typo-tolerant search.",
            "Active (non-archived, non-deleted) notes only: userId, isDeleted, isArchived, isPinned, hasSummary, title, content, tags, coverUrl, attachmentCount, createdAt, and updatedAt. Archived, trashed, permanently deleted notes, and purged accounts are removed from the search index.",
          ],
          [
            "Brevo",
            "Transactional account emails.",
            "Recipient email address, display name, subject, and HTML/text body for email verification links (24h), password reset links (30m), password-changed alerts, 5-day deletion scheduled notices, and deletion-cancelled confirmations.",
          ],
          [
            "Google OAuth 2.0 (optional)",
            "Only if you choose Sign in with Google.",
            "Requests profile and email scopes. MindVault receives and stores your Google ID, display name, email address, and avatar URL.",
          ],
          [
            "GitHub OAuth 2.0 (optional)",
            "Only if you choose Sign in with GitHub.",
            "Requests user:email scope. MindVault receives and stores your GitHub ID, display name or username, primary email address, and avatar URL.",
          ],
          [
            "Upstash Redis (optional)",
            "When configured on the server, for rate limiting.",
            "Rate-limit identifier keys only: your user ID (when signed in) or IP address on /api and /auth routes, and your IP address (or x-forwarded-for) on auth endpoints (15 requests per 15-minute window). Note contents are never sent to Upstash.",
          ],
          [
            "Google Forms",
            "Only if you voluntarily click the Feedback link and submit the form.",
            "MindVault opens an external Google Form in a new tab and does not automatically pass your account details or notes to it. Anything you type and submit in the form is collected and processed by Google Forms under Google's privacy policy.",
          ],
          [
            "Web3Forms",
            "Only if you submit the Contact form on the landing page.",
            "Sends the name, email address, and message you enter directly to Web3Forms (api.web3forms.com) so your query can be delivered by email. MindVault does not send your notes or account credentials.",
          ],
          [
            "Hosting provider (e.g., Render)",
            "Always (serves the app and API).",
            "Processes HTTP/HTTPS requests, IP addresses, and server logs through a reverse proxy (Express trust proxy is set to 1).",
          ],
        ],
      },
      {
        type: "callout",
        title: "Important note about Gemini's unpaid tier",
        text: "MindVault uses Gemini's unpaid tier for AI writing tools, voice transcription, embeddings (gemini-embedding-2), Smart search, and Ask Your Notes: Google may use submitted text, audio, active note chunks, queries, and responses to improve its products, and human reviewers may read them—even though generation requests pass store: false. Don't use AI tools or Smart search on sensitive or personal information.",
      },
    ],
  },
  {
    id: "security",
    title: "Security Measures (and Honest Limits)",
    blocks: [
      {
        type: "ul",
        items: [
          "Password hashing: email/password credentials are hashed with bcrypt before storage.",
          "Hashed single-use auth tokens: email verification and password reset links store only SHA-256 hashes, expire automatically, and invalidate a reset token after 3 failed attempts.",
          "Session protections: cookies use HttpOnly, SameSite=Lax, and Secure in production. Updating your password revokes other active sessions while keeping your current session signed in.",
          "Abuse prevention: rolling 24-hour per-user quotas (3 verification emails/day with 60s cooldown, 3 forgot-password emails/day with 5m cooldown, 3 password changes/day, 1 deletion request/day, 3 avatar uploads/day, 5 notes with image uploads/day, 20 AI requests/day, 25 Ask your notes requests/day, and 30 Smart search requests/day) plus optional Upstash rate limiting.",
        ],
      },
      {
        type: "p",
        text: "Important limitation: MindVault does not provide end-to-end encryption. Notes are stored in MongoDB in readable form so the server can display them, export them, index active notes in Elasticsearch (when enabled), and send text or audio to Gemini when you click an AI button.",
      },
    ],
  },
  {
    id: "data-retention",
    title: "Data Retention & Server Logs",
    blocks: [
      {
        type: "ul",
        items: [
          "Active account and notes: kept until you edit them, delete them, or delete your account.",
          "Archived notes: kept indefinitely until you unarchive or delete them.",
          "Recycle Bin (soft-deleted notes): kept until you restore or permanently delete them. MindVault does not automatically purge notes from the Recycle Bin after a set number of days.",
          "Sessions: expire automatically after 14 days (or earlier if you sign out or change your password from another device).",
          "Auth tokens: email verification tokens expire after 24 hours; password reset tokens expire after 30 minutes (or after 3 failed attempts).",
          "Usage quota records: expire automatically via MongoDB TTL after 24 hours.",
          "Server logs and provider backups: the backend logs operational events and errors to standard server output (which may include resource IDs or error messages), and hosting/database/third-party providers manage their own backups and request logs under their respective retention policies.",
        ],
      },
    ],
  },
  {
    id: "export-data",
    title: "Exporting Your Data",
    blocks: [
      {
        type: "p",
        text: "When signed in, you can download a copy of your account data anytime from your Profile page (endpoint: GET /auth/export). The downloaded file (mindvault-export.json) contains:",
      },
      {
        type: "ul",
        items: [
          "The export timestamp (exportedAt).",
          "Your basic profile details: user ID, display name, email address, avatar URL array, creation date, whether a password is set, email verification status, and connected login providers.",
          "Your total note count and all of your notes—including active, archived, and Recycle Bin notes (with Markdown content, tags defaulting to [] for older notes, AI summaries, and image attachment URLs/IDs).",
        ],
      },
      {
        type: "p",
        text: "Password hashes and internal verification/reset tokens are excluded from the export.",
      },
    ],
  },
  {
    id: "account-deletion",
    title: "Account Deletion & 5-Day Grace Period",
    blocks: [
      {
        type: "p",
        text: "You can request account deletion from your Profile page (endpoint: DELETE /auth/account). You must type DELETE to confirm, and accounts with a password must also enter their current password.",
      },
      {
        type: "ul",
        items: [
          "5-day grace period: requesting deletion does not erase your data right away. MindVault sets deletionScheduledAt and deleteAfter to 5 days in the future, logs you out immediately, and attempts to send a notice email via Brevo.",
          "Cancelling deletion: signing back in before the 5-day deadline automatically cancels scheduled deletion, clears both timestamps, and sends a confirmation email.",
          "Permanent purge after 5 days: a cleanup job runs on server startup and every 6 hours (and is also checked on sign-in). Once the deadline passes, MindVault deletes your avatar and note images from Cloudinary, removes your notes from Elasticsearch, deletes your NoteChunk embeddings and RagSyncJob queue records, Note, AuthToken, legacy UsageEvent, matching session documents, and finally your User record.",
          "Quota bucket note: rolling rate-limit counters stored in the usage_buckets collection are not explicitly deleted by the purge job; they expire automatically via MongoDB TTL within 24 hours.",
        ],
      },
      {
        type: "p",
        text: "This cleanup covers live MindVault application records. Residual copies may remain temporarily in third-party backups, server logs, or provider records until those systems rotate or expire them.",
      },
    ],
  },
  {
    id: "changes-and-contact",
    title: "Changes to This Policy & Contact",
    blocks: [
      {
        type: "p",
        text: 'If MindVault changes how it collects, uses, or stores data, we will update this page and change the "Last updated" date at the top.',
      },
      {
        type: "contact",
        prefix: "For privacy questions, corrections, or data requests, contact: ",
        email: SITE_INFO.contactEmail,
      },
    ],
  },
];
