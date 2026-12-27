 <div align="center">

<img src="frontend/public/mindvault_logo.png" alt="MindVault Logo" width="100" />

# MindVault

### Your thoughts. Your space. Your knowledge.

Capture ideas, organize notes, save memories, and find everything when you need it.

**[Live Demo](https://mindvault-0kwn.onrender.com)** · **[Report Issue or Give Feedback](https://github.com/Ashutoshmore24/MindVault/issues)**

</div>

---

## ✨ About MindVault 

MindVault is a personal knowledge space designed to keep your thoughts organized and accessible.

Whether it's a quick idea, an important note, an image, or something worth remembering, MindVault helps you capture it, manage it, and find it effortlessly.

## 🚀 Features

- **Smart Notes** — Create, edit, pin, archive, and organize your notes with **Load More** pagination.
- **Rich Markdown Editor** — Format notes with headings, checklists, lists, code blocks, links, and live preview.
- **Voice-to-Note** — Record audio directly in the editor and transcribe it into note content with Gemini.
- **AI Grammar Correction** — Fix spelling and grammar for both title and description in one click (with Undo).
- **AI Title Suggestions** — Generate meaningful titles from your note descriptions.
- **AI Summaries** — Turn lengthy notes into concise, meaningful summaries.
- **Instant Search** — Find notes quickly with typo-tolerant Elasticsearch fuzzy search (automatic MongoDB fallback).
- **Image Attachments** — Attach up to 5 images per note (5 MB each, 15 MB total per upload) via Cloudinary.
- **Archive** — Move notes out of your main vault without deleting them; unarchive anytime.
- **Recycle Bin** — Soft-delete notes, restore them, or remove them permanently.
- **Secure Authentication** — Email & password (strict email verification required), Google, or GitHub OAuth, plus forgot/reset password and per-IP auth rate limiting.
- **Transactional Email Delivery** — Brevo API integration for email verification, password reset links, password-change security alerts, and 5-day account deletion notices.
- **Rolling 24-Hour Usage Limits** — MongoDB TTL-backed per-user quotas to protect email delivery and media storage.
- **Responsive Design & Mobile Menu** — Adaptive split-screen auth, mobile hamburger navigation drawer, smooth animations, and instant dark/light mode switching.
- **Privacy Controls** — Export your vault as JSON and manage account deletion with a 5-day grace period.

## 🛠️ Built With

| Frontend | Backend & Services |
|---|---|
| React 19 | Node.js & Express |
| Vite 8 | MongoDB & Mongoose |
| Tailwind CSS | Passport.js |
| DaisyUI | Elasticsearch |
| React Router | Upstash Redis |
| Axios | Cloudinary |
| Lucide React | Google Gemini AI |
| React Markdown | Brevo Email API |

## 🛡️ Usage Limits (Rolling 24-Hour Window)

Per-user quotas are tracked with MongoDB TTL records (`UsageEvent`) using an exact rolling 24-hour window and return `429` with `Retry-After` headers when exceeded:

| Action | Limit | Cooldown / Extra Rules |
|---|---|---|
| Email verification / resend | 3 / day | 60-second cooldown (signup counts as #1) |
| Forgot password emails | 3 / day | 5-minute cooldown |
| Password reset | — | 30-min token expiry; invalidated after 3 failed attempts |
| Password changes | 3 / day | Checked before hashing; refunded if save fails |
| Account deletion requests | 1 / day | 5-day cancellation grace period |
| Profile picture uploads | 3 / day | 5 MB max per image |
| Notes with image attachments | 5 / day | Up to 5 images/note, 5 MB/image, 15 MB total per upload |

## 🏗️ Project Structure

```text
MindVault/
├── backend/
│   └── src/
│       ├── auth/
│       ├── config/
│       │   └── email.js           # Brevo transactional email service
│       ├── controllers/
│       ├── middleware/
│       │   ├── authRateLimiter.js # Per-IP sliding-window limiter for auth routes
│       │   └── upload.js          # Multer validation (5 MB/image, 15 MB total)
│       ├── models/
│       │   ├── AuthToken.js       # SHA-256 hashed TTL tokens (verify & reset)
│       │   └── UsageEvent.js      # Rolling 24-hour per-user usage events (TTL)
│       ├── routes/
│       ├── utils/
│       │   ├── accountCleanup.js  # 5-day deletion grace period cleanup
│       │   ├── authTokens.js      # Token issuance, cooldown & attempt lockouts
│       │   └── usageLimits.js     # Rolling 24h limit evaluation & refunds
│       └── server.js
│
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── lib/
│       ├── pages/
│       │   ├── ArchivePage.jsx
│       │   ├── VerifyEmailPage.jsx
│       │   ├── ForgotPasswordPage.jsx
│       │   └── ResetPasswordPage.jsx
│       └── App.jsx
│
├── .github/
├── package.json
└── README.md
```
## Architecture Diagram :
<img width="1562" height="1449" alt="Architecture_diag" src="https://github.com/user-attachments/assets/226e8b96-e243-4ae2-aac3-31f32a469828" />


## ⚡ Getting Started

Want to run MindVault locally? Let's get started.

**1. Clone the repository**

```bash
git clone https://github.com/Ashutoshmore24/MindVault.git
cd MindVault
```

**2. Install dependencies**

```bash
npm install --prefix backend
npm install --prefix frontend
```

**3. Configure environment variables**

Create a `.env` file inside the `backend` directory.

Add the required credentials for MongoDB, session authentication, Cloudinary and other integrations.

See the environment variable reference below.

**4. Start the application**

Open two terminals.

Backend:

```bash
npm run dev --prefix backend
```

Frontend:

```bash
npm run dev --prefix frontend
```

**5. Open MindVault**

Visit `http://localhost:5173` and start organizing your thoughts!

## 🔐 Environment Variables

The backend uses environment variables for configuration.

| Variable | Purpose |
|---|---|
| `PORT` | Backend server port |
| `SESSION_SECRET` | Session security |
| `CLIENT_URL` | Frontend URL |
| `MONGO_URL` | MongoDB connection |
| `GOOGLE_CLIENT_ID` | Google authentication |
| `GOOGLE_CLIENT_SECRET` | Google authentication |
| `GITHUB_CLIENT_ID` | GitHub authentication |
| `GITHUB_CLIENT_SECRET` | GitHub authentication |
| `CLOUDINARY_CLOUD_NAME` | Media storage |
| `CLOUDINARY_API_KEY` | Cloudinary access |
| `CLOUDINARY_API_SECRET` | Cloudinary access |
| `UPSTASH_REDIS_REST_URL` | Rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Rate limiting |
| `ELASTICSEARCH_NODE` | Smart search |
| `ELASTICSEARCH_API_KEY` | Search authentication |
| `GEMINI_API_KEY` | AI summaries, grammar fixes, title suggestions & voice transcription |
| `GEMINI_MODEL` | Optional Gemini model override (defaults to `gemini-3.5-flash-lite`) |
| `BREVO_API_KEY` | Transactional email delivery via Brevo API |
| `EMAIL_FROM` | Verified sender email address in Brevo |
| `EMAIL_FROM_NAME` | Sender display name (defaults to `MindVault`) |

Some integrations are optional. MindVault supports MongoDB-based Standard search when Elasticsearch is not configured. When `BREVO_API_KEY` or `EMAIL_FROM` is unset in local development, verification and password-reset links are printed to the backend console instead of sending live emails (production returns `503`).

**Important:** Never commit your `.env` file or expose your API credentials.

## ☁️ Deployment

MindVault supports deployment through:

**Render** — Full-stack application hosting.


GitHub Actions automates frontend validation, build checks and deployment triggers.

## 🤝 Contributing

Have an idea to make MindVault better?

Contributions, suggestions and bug reports are always welcome.

1. Fork the repository.
2. Create a new branch.
3. Make your changes.
4. Submit a Pull Request.

## 📜 License

This project is licensed under the **[MIT License](https://github.com/Ashutoshmore24/MindVault/blob/main/LICENSE)**.

---

<div align="center">

### Made with 💜 by [Ashutosh More](https://github.com/Ashutoshmore24)

*Capture. Organize. Remember.*

</div>
