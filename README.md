<div align="center">

<img src="frontend/public/mindvault_logo.png" alt="MindVault Logo" width="100" />

# MindVault

### Your thoughts. Your space. Your knowledge.

Capture ideas in Markdown or voice, organize with tags, pin, archive, and find everything when you need it.

**[Live Demo](https://mindvault-0kwn.onrender.com)** · **[Send Feedback](https://docs.google.com/forms/d/e/1FAIpQLSfIcuydLta9A_ul_x99cbdLkujeKpptnpovGOy5jZ0WsGay4A/viewform?usp=publish-editor)** · **[Report Issue](https://github.com/Ashutoshmore24/MindVault/issues)**

</div>

---

## ✨ About MindVault

MindVault is a personal note-taking workspace designed to keep your thoughts organized, searchable, and portable. Version 1.0 brings together rich Markdown editing, voice transcription, Gemini AI helpers, tags, combinable filters, sorting, local draft autosave, and Markdown/PDF exports in one responsive web app.

## 🚀 Features

- **Smart Notes & Organization** — Create, edit, pin, archive, soft-delete (Recycle Bin), restore, and paginate notes with **Load More**.
- **Tags** — Add up to 5 lowercase tags per note (max 20 characters each, no duplicates), validated on both frontend and backend.
- **Combinable Filters & Sorting** — Filter by **Pinned**, **Summarized**, **With images**, and clickable `#tag` chips (with live counts from `GET /api/notes/tags`). Sort by **Created date**, **Updated date**, or **Title (A–Z)** while keeping pinned notes first—works with search and pagination.
- **Rich Markdown Editor** — Headings, checklists, lists, tables, blockquotes, links, fenced code blocks, and Write / Split / Preview modes.
- **Draft Autosave** — Unsaved create and edit drafts are autosaved locally in `localStorage` per user and per note, with **Restore** / **Discard** prompts, cleared automatically on save, sign-out, or account deletion.
- **Download as Markdown or PDF** — Download the last saved version of any note as `.md` (safe filename) or open a clean print view to save as PDF (always light print theme, hidden app chrome, images and code blocks contained within the page).
- **Voice-to-Note** — Record audio inside the editor and transcribe directly into note content with Gemini (unpaid tier).
- **AI Writing Tools** — One-click **AI Summaries**, **Fix Grammar** (title + content with Undo), and **Suggest Title**.
- **Typo-Tolerant Search** — Debounced Elasticsearch fuzzy search across titles, tags, and content with automatic MongoDB fallback.
- **Image Attachments** — Up to 5 images per note (5 MB each, 15 MB total per upload) via Cloudinary.
- **Authentication & Email Delivery** — Email & password (strict verification required), Google & GitHub OAuth, forgot/reset password, and Brevo transactional emails.
- **Usage Limits & Rate Limiting** — Rolling 24-hour per-user quotas (atomic MongoDB buckets) and Upstash Redis rate limiting.
- **Privacy & Legal** — Public `/privacy` page, reusable footer with GitHub and Google Forms Feedback link, JSON data export, and 5-day account deletion grace period.
- **Responsive UI** — Mobile hamburger drawer, smooth animations with `prefers-reduced-motion` support, and instant dark/light mode.

## 📸 Screenshots

| Dashboard (Dark Theme) | Rich Markdown Editor (Split View) |
|---|---|
| ![MindVault Dashboard](frontend/public/screenshots/dashboard.webp) | ![MindVault Split Markdown Editor](frontend/public/screenshots/editor-split.webp) |

| AI Summary View | Typo-Tolerant Fuzzy Search |
|---|---|
| ![MindVault AI Summary](frontend/public/screenshots/ai-summary.webp) | ![MindVault Fuzzy Search](frontend/public/screenshots/search-typo.webp) |

<div align="center">

<img src="frontend/public/screenshots/mobile-dashboard.webp" alt="MindVault Mobile Dashboard" width="280" />

</div>

## 🏷️ Version 1.0

**MindVault v1.0.0** marks the first complete release of the core product:

- Public **Vault** landing page (`/`) and pre-rendered **Privacy Policy** (`/privacy`) with `sitemap.xml` and `robots.txt`.
- Full note lifecycle: create, edit, pin, archive, Recycle Bin, restore, and permanent delete.
- **Tags** (max 5/note, 20 chars, lowercase, no duplicates) indexed in MongoDB and Elasticsearch and included in JSON export.
- **Combinable filters & sorting** (`updated`, `created`, `title`, pinned-first) synced to URL query parameters.
- **Local draft autosave** per user and per note with Restore / Discard prompts and cleanup on save/sign-out.
- **Note exports** in Markdown (`.md`) and clean Save-as-PDF print view using the last saved version.
- **Gemini AI** tools (summaries, grammar fix, title suggestion, voice transcription) with explicit unpaid-tier disclosure and sensitive-data warnings beside AI controls.
- **18+ eligibility notice** on signup and in the privacy policy.
- **Google Forms Feedback** links in the site footer and Profile page.
- Automated backend tests (`node:test`) covering tag validation, filtering, sorting, search, export, and ownership checks.

## 🔮 Future Scope

- Shareable read-only note links or collaborative workspaces.
- Bulk actions (archive, tag, or delete multiple notes at once).
- Folders / notebooks or nested collections alongside tags.
- Full-vault export as a ZIP of Markdown files (in addition to JSON).
- Offline-first editing with background sync.
- Optional paid Gemini API tier or bring-your-own-key mode for private AI processing.

## 🛠️ Built With

| Frontend | Backend & Services |
|---|---|
| React 19 | Node.js & Express |
| Vite 8 | MongoDB & Mongoose |
| Tailwind CSS & DaisyUI | Passport.js (Local, Google, GitHub) |
| React Router | Elasticsearch (fuzzy search) |
| Axios | Upstash Redis (rate limiting) |
| Lucide React | Cloudinary (image storage) |
| React Markdown + remark-gfm | Google Gemini AI (`@google/genai`) |
| React Hot Toast | Brevo Email API |

## 🛡️ Usage Limits (Rolling 24-Hour Window)

Per-user quotas use atomic single-document MongoDB buckets (`usage_buckets`, 24h TTL) and return `429` with `Retry-After` headers when exceeded:

| Action | Limit | Cooldown / Extra Rules |
|---|---|---|
| Email verification / resend | 3 / day | 60-second cooldown (signup counts as #1) |
| Forgot password emails | 3 / day | 5-minute cooldown |
| Password reset | — | 30-min token expiry; invalidated after 3 failed attempts |
| Password changes | 3 / day | Other active sessions revoked after change |
| Account deletion requests | 1 / day | 5-day cancellation grace period |
| Profile picture uploads | 3 / day | 5 MB max per image |
| Notes with image attachments | 5 / day | Up to 5 images/note, 5 MB/image, 15 MB total per upload |
| AI requests | 20 / day | Shared across summarize, grammar, title, and voice; refunded on error |

## 🏗️ Project Structure

```text
MindVault/
├── backend/
│   ├── src/
│   │   ├── auth/                # Passport Local, Google, GitHub strategies
│   │   ├── config/              # DB, Cloudinary, Elasticsearch, Gemini, Brevo, Upstash
│   │   ├── controllers/         # Auth & Notes controllers
│   │   ├── middleware/          # Rate limiters & Multer upload validation
│   │   ├── models/              # User, Note, AuthToken, UsageEvent
│   │   ├── routes/              # /auth and /api/notes routes
│   │   ├── utils/               # tags, authTokens, usageLimits, accountCleanup
│   │   └── server.js
│   └── test/                    # node:test suites (tags, filters, sorting, ownership)
│
├── frontend/
│   ├── public/screenshots/      # Product screenshots (WebP)
│   ├── scripts/prerender.mjs    # Pre-renders / and /privacy into dist/
│   └── src/
│       ├── components/          # Navbar, NoteCard, TagInput, SiteFooter, RichMarkdownEditor
│       ├── data/                # landingContent.js, privacyContent.js
│       ├── lib/                 # axios, drafts, noteExport, seo, themeContext, utils
│       └── pages/               # Landing, Home, Create, NoteDetail, Archive, Trash, Profile, Auth, Privacy
│
├── package.json
└── README.md
```

## Architecture Diagram

<img width="1562" height="1449" alt="Architecture_diag" src="https://github.com/user-attachments/assets/226e8b96-e243-4ae2-aac3-31f32a469828" />

## ⚡ Getting Started (Local Setup)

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

Create `backend/.env` and add the variables from the table below. Required for local use: `PORT`, `SESSION_SECRET`, `CLIENT_URL`, and `MONGO_URL`. Optional integrations fall back cleanly when unset (MongoDB search when Elasticsearch is unset; console verification/reset links in dev when Brevo is unset).

**4. Run tests, lint, and build**

```bash
npm test --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

**5. Start the development servers**

Open two terminals:

```bash
# Terminal 1 — Backend
npm run dev --prefix backend

# Terminal 2 — Frontend
npm run dev --prefix frontend
```

**6. Open MindVault**

Visit `http://localhost:5173`.

## 🔐 Environment Variables

| Variable | Purpose |
|---|---|
| `PORT` | Backend server port (default `5000`) |
| `SESSION_SECRET` | Session cookie signing secret |
| `CLIENT_URL` | Frontend origin URL (e.g. `http://localhost:5173`) |
| `MONGO_URL` | MongoDB connection string |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Google OAuth 2.0 |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional GitHub OAuth 2.0 |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Optional image uploads |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional Redis rate limiting |
| `ELASTICSEARCH_NODE` / `ELASTICSEARCH_API_KEY` | Optional fuzzy search |
| `GEMINI_API_KEY` | Optional AI summaries, grammar, titles, voice transcription |
| `GEMINI_MODEL` | Optional Gemini model override (defaults to `gemini-3.5-flash-lite`) |
| `BREVO_API_KEY` | Transactional email delivery via Brevo API |
| `EMAIL_FROM` / `EMAIL_FROM_NAME` | Verified sender email and display name |

**Important:** Never commit your `.env` file or expose API credentials.

## ☁️ Deployment

MindVault is deployed on **Render** (`https://mindvault-0kwn.onrender.com`). The build runs `npm run build` (which installs backend + frontend deps, builds Vite, and pre-renders `/` and `/privacy` into `frontend/dist`).

## 🤝 Contributing

Contributions, suggestions, and bug reports are welcome.

1. Fork the repository.
2. Create a new branch.
3. Make your changes and run tests/build.
4. Submit a Pull Request.

## 📜 License

This project is licensed under the **[MIT License](https://github.com/Ashutoshmore24/MindVault/blob/main/LICENSE)**.

---

<div align="center">

### Made with 💜 by [Ashutosh More](https://github.com/Ashutoshmore24)

*Capture. Organize. Remember.*

</div>
