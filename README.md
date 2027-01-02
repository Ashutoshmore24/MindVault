<div align="center">
 
<img src="frontend/public/mindvault_logo.png" alt="MindVault Logo" width="100" />
 
# MindVault
 
### Your thoughts. Your space. Your knowledge.
 
Capture ideas in Markdown or voice, organize with tags, pin, archive, and find everything when you need it.
 
**[Live Demo](https://mindvault-0kwn.onrender.com)** · **[Send Feedback](https://docs.google.com/forms/d/e/1FAIpQLSfIcuydLta9A_ul_x99cbdLkujeKpptnpovGOy5jZ0WsGay4A/viewform?usp=publish-editor)** · **[Report Issue](https://github.com/Ashutoshmore24/MindVault/issues)**
 
</div>
 
---
 
## ✨ About MindVault
 
MindVault is a personal note-taking workspace designed to keep your thoughts organized, searchable, and portable. It pairs a redesigned **Masonry vault UI** and floating glass pill navbar with rich Markdown editing, voice transcription, Gemini AI helpers, tags, combinable filters, sorting, MongoDB Atlas Search, Smart AI Search, Ask Your Notes (RAG), local draft autosave, and Markdown/PDF exports.
 
## 🚀 Features
 
- **Smart Notes & Masonry Vault** — Create, edit, pin, archive, soft-delete (Recycle Bin), restore, and paginate notes with **Load More** inside a balanced Masonry layout (3/2/1 columns) with full-bleed cover photos, capsule `#tag` pills, and date + action footers.
- **Tags** — Add up to 5 lowercase tags per note (max 20 characters each, no duplicates), validated on both frontend and backend.
- **Unified Search Toolbar & Sorting** — Single-row toolbar with an integrated **Smart AI Search** pill, **Sort** dropdown (`Newest`, `Updated`, `Title (A–Z)`, pinned notes first), **Tags** dropdown with live counts (`GET /api/notes/tags`), and **Filter** dropdown (`Pinned`, `Summarized`, `With images`)—combined into a single **Filters** popover on mobile.
- **Rich Markdown Editor** — Headings, checklists, lists, tables, blockquotes, links, fenced code blocks, and Write / Split / Preview modes.
- **Draft Autosave** — Unsaved create and edit drafts are autosaved locally in `localStorage` per user and per note, with **Restore** / **Discard** prompts, cleared automatically on save, sign-out, or account deletion.
- **Download as Markdown or PDF** — Download the last saved version of any note as `.md` (safe filename) or open a clean print view to save as PDF (always light print theme, hidden app chrome, images and code blocks contained within the page).
- **Voice-to-Note** — Record audio inside the editor and transcribe directly into note content with Gemini (unpaid tier).
- **AI Writing Tools** — One-click **AI Summaries**, **Fix Grammar** (title + content with Undo), and **Suggest Title**.
- **Smart AI Search (RAG Semantic Search)** — Toggle **Smart AI Search** inside the search bar to search notes by meaning using **Gemini Embedding 2** (`gemini-embedding-2`, 512 dims, unpaid tier) and **MongoDB Atlas Vector Search**, scoped strictly to your session user and active embedding model. Filters out weak matches using `SMART_SEARCH_MIN_SCORE=0.81` and `SMART_SEARCH_MAX_GAP=0.03` (showing **"No close matches"** when nothing passes), with automatic fallback to Atlas Search on error (30/day quota; empty queries never call Gemini).
- **Ask Your Notes** — Chat-style page (`/ask`) that retrieves your top 5 relevant note sections (plus MindVault's Privacy Policy sections from `privacyContent.js`, filtered at `RAG_MIN_SCORE=0.81`), supports follow-ups via an unstored server-enforced ~2,000-token exchange window (rewritten to a standalone question, grounded only in retrieved chunks, with **New chat** reset), answers strictly via **Gemini** (`store: false`, prompt-injection delimited), deduplicates source links with matching-section counts, clearly reports unindexed/partially indexed vaults, and refuses with zero links when neither notes nor policy have the answer (25/day quota; refunded only on service failures).
- **Typo-Tolerant Search** — Debounced **MongoDB Atlas Search** (`$search` + fuzzy) across titles, tags, and content with automatic MongoDB regex fallback—zero separate third-party search service.
- **Profile & Vault Overview** — Centered emerald-ring avatar hero card, connected provider and verification badges, copyable Account ID, collapsible **Edit Profile** (display name & password), 3-column **Vault Overview** (Total Notes, Summarized Notes, Last Modified), inline **Preferences & Session** card (pill theme switch, JSON export, Google Forms feedback, Logout), and collapsible **Account Deletion** with 5-day grace period.
- **Image Attachments** — Up to 5 images per note (5 MB each, 15 MB total per upload) via Cloudinary.
- **Authentication & Email Delivery** — Email & password (strict verification required), Google & GitHub OAuth, forgot/reset password, and Brevo transactional emails.
- **Usage Limits & Rate Limiting** — Rolling 24-hour per-user quotas (atomic MongoDB buckets) and Upstash Redis rate limiting.
- **Privacy & Legal** — Public `/privacy` page, reusable footer with GitHub and Google Forms Feedback link, JSON data export, and 5-day account deletion grace period.
- **Modern Responsive UI** — Floating glass pill navbar, full-height slide-over mobile hamburger sidebar, fixed mobile bottom navigation bar (`Notes`, `Ask AI`, `Search`, `Account`), smooth animations with `prefers-reduced-motion` support, and instant dark/light mode.
 
## 🧠 How RAG Works
 
- MindVault RAG workflow
<img width="2340" height="2025" alt="mindvault-rag-flow" src="https://github.com/user-attachments/assets/8e0fc713-ddff-4a79-b4ad-cc28fb1e9b3b" />


 
1. **Indexing:** saved notes and the privacy policy are split into chunks and embedded with Gemini.
2. **Storage:** the vectors are kept in MongoDB, with policy chunks separate from note chunks.
3. **Ask:** follow-ups are rewritten, the most relevant chunks are retrieved, and Gemini answers only from them, with source links.
4. **Smart search:** notes are matched by meaning, and weak matches are filtered out.
 
## 📸 Screenshots

| Masonry Vault Dashboard (Dark Theme) | Rich Markdown Editor (Split View) |
|---|---|
| ![MindVault Dashboard](frontend/public/screenshots/dashboard.webp) | ![MindVault Split Markdown Editor](frontend/public/screenshots/editor-split.webp) |

| Ask Your Notes (RAG) | AI Summary View |
|---|---|
| ![MindVault Ask Your Notes](frontend/public/screenshots/ask-ai.webp) | ![MindVault AI Summary](frontend/public/screenshots/ai-summary.webp) |

| Typo-Tolerant Atlas Search | Profile & Vault Overview |
|---|---|
| ![MindVault Atlas Search](frontend/public/screenshots/search-typo.webp) | ![MindVault Profile Page](frontend/public/screenshots/profile-page.webp) |

<div align="center">

<img src="frontend/public/screenshots/mobile-dashboard.webp" alt="MindVault Mobile Dashboard" width="280" />

</div>
 
## 🏷️ Version 1.1.0 (RAG)
 
- **Background RAG Indexing:** `NoteChunk` (512-dim **Gemini Embedding 2** `gemini-embedding-2` vectors, model-scoped so vectors from different models are never compared) + durable `RagSyncJob` queue persisted before save responses return; Markdown chunking (~300–500 tokens with title & tags), SHA-256 content-hash dedupe, stale-write re-read guards, RPM/TPM/daily-RPD safety throttling below free-tier limits, retry worker (keeps `429` jobs `pending`), and `backend/scripts/backfillEmbeddings.js`.
- **Smart Search:** `GET /api/notes/search?mode=smart` powered by Atlas `$vectorSearch` with session-only `user` + `model` filtering, empirical `minScore=0.81` + `maxGap=0.03` noise filtering (**"No close matches"** empty state), frontend **Smart search** toggle, per-user daily quota (`30 / 24h`), and keyword fallback.
- **Ask Your Notes (`/ask`):** `POST /api/notes/ask` retrieving top 5 chunks (`RAG_MIN_SCORE`), follow-up question rewriting via a server-enforced unstored ~2,000-token window of complete exchanges (with **New chat**), strict grounded Gemini answers with prompt-injection defense (`<notes_data>` delimiter), server-mapped integer citations (`citedChunkNumbers` `1`–`5`, invalid/duplicate values ignored, unverified answers suppressed), clear unindexed/partially indexed messaging, `25 / 24h` quota (refunded only on service errors), and clean chat UI.
- **Models & RAG Utilities:** `NoteChunk`, `RagSyncJob`, `PolicyChunk` (embedded from `frontend/src/data/privacyContent.js`), `atlasSearch.js` (`$search` + fuzzy replacing Elasticsearch), `vectorSearch.js`, `ragSync.js`, `privacyPolicyRag.js`, and `chatHistory.js`.
- **UI Redesign:** Floating glass pill navbar, right slide-over hamburger sidebar, fixed mobile bottom navigation bar (`MobileBottomNav`), unified search/sort/tags/filter toolbar with integrated **Smart AI Search** pill, default balanced **Masonry** vault layout, and redesigned **Profile** page with copyable Account ID and 3-column Vault Overview.
- **Evaluation Scripts:** `backend/scripts/evalSearch.js` (Atlas `$vectorSearch` vs Atlas `$search` vs keyword + two-user isolation + threshold sweep) and `backend/scripts/evalAsk.js` (live Gemini Ask + prompt-injection test note).
- **Privacy & Config:** Updated `/privacy` for Gemini Embedding 2 on the unpaid tier (plus `rag_provider_quota` daily counter), and `backend/.env.example`.
 
## 🏷️ Version 1.0
 
**MindVault v1.0.0** marks the first complete release of the core product:
 
- Public **Vault** landing page (`/`) and pre-rendered **Privacy Policy** (`/privacy`) with `sitemap.xml` and `robots.txt`.
- Full note lifecycle: create, edit, pin, archive, Recycle Bin, restore, and permanent delete.
- **Tags** (max 5/note, 20 chars, lowercase, no duplicates) indexed in MongoDB Atlas Search and included in JSON export.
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
| React Router | MongoDB Atlas Search (`$search` + fuzzy) |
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
| AI requests (summarize / grammar / title / voice) | 20 / day | Shared across editor AI tools; refunded on error |
| Ask your notes (`rag_ask`) | 25 / day | 1 quota per question (including follow-up rewrites); refunded only on embedding/Atlas/Gemini failures (not "no relevant notes") |
| Smart search (`smart_search`) | 30 / day | Empty queries never call Gemini; refunded on fallback error |
 
## 🏗️ Project Structure
 
```text
MindVault/
├── backend/
│   ├── src/
│   │   ├── auth/                # Passport Local, Google, GitHub strategies
│   │   ├── config/              # DB, Cloudinary, Gemini, Brevo, Upstash
│   │   ├── controllers/         # Auth & Notes controllers
│   │   ├── middleware/          # Rate limiters & Multer upload validation
│   │   ├── models/              # User, Note, NoteChunk, PolicyChunk, RagSyncJob, AuthToken, UsageEvent
│   │   ├── routes/              # /auth and /api/notes routes
│   │   ├── utils/               # atlasSearch, vectorSearch, ragSync, embed, chunker, privacyPolicyRag, chatHistory, tags, authTokens, usageLimits, accountCleanup
│   │   └── server.js
│   └── test/                    # node:test suites (RAG, Atlas Search, tags, filters, sorting, ownership)
│
├── frontend/
│   ├── public/screenshots/      # Product screenshots (WebP)
│   ├── scripts/prerender.mjs    # Pre-renders /, /login, and /privacy into dist/
│   └── src/
│       ├── components/          # Navbar, MobileBottomNav, NoteCard, TagInput, SiteFooter, RichMarkdownEditor
│       ├── data/                # landingContent.js, privacyContent.js
│       ├── lib/                 # axios, drafts, noteExport, seo, themeContext, utils
│       └── pages/               # Landing, Home, Ask, Create, NoteDetail, Archive, Trash, Profile, Auth, Privacy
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

Create `backend/.env` (see `backend/.env.example` for all supported variables). Required for local use: `PORT`, `SESSION_SECRET`, `CLIENT_URL`, and `MONGO_URL`. Optional integrations fall back cleanly when unset (standard MongoDB search when Atlas Search index is absent or `GEMINI_API_KEY` is unset; console verification/reset links in dev when Brevo is unset).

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
| `ATLAS_SEARCH_INDEX` | Optional Atlas Search index override (defaults to `notes_search_index`) |
| `GEMINI_API_KEY` | Optional AI summaries, grammar, titles, voice transcription, embeddings (`gemini-embedding-2`, 512 dims), Smart search & Ask |
| `GEMINI_MODEL` | Optional Gemini generation model override (defaults to `gemini-3.5-flash-lite`) |
| `RAG_VECTOR_INDEX` | Atlas Vector Search index name (defaults to `vector_index`) |
| `RAG_MIN_SCORE` | Minimum Atlas cosine score for Ask your notes (defaults to `0.81`) |
| `RAG_HISTORY_TOKEN_BUDGET` | Server-enforced token budget for Ask follow-up history window (defaults to `2000`) |
| `SMART_SEARCH_MIN_SCORE` / `SMART_SEARCH_MAX_GAP` | Smart search relevance filter (defaults `0.81` min score, `0.03` max gap from top result) |
| `GEMINI_EMBED_MAX_RPM` / `GEMINI_EMBED_MAX_TPM` / `GEMINI_EMBED_MAX_RPD` | Free-tier embedding safety caps (defaults `80` items/min, `24000` est. TPM, `850` items/day) |
| `GEMINI_EMBED_BATCH_SIZE` / `RAG_WORKER_MAX_RPM` | Backfill & retry-worker throttling (defaults batch `16`, worker `30` items/min) |
| `BREVO_API_KEY` | Transactional email delivery via Brevo API |
| `EMAIL_FROM` / `EMAIL_FROM_NAME` | Verified sender email and display name |
 
**Important:** Never commit your `.env` file or expose API credentials.
 
## ☁️ Deployment
 
MindVault is deployed on **Render** (`https://mindvault-0kwn.onrender.com`). The build runs `npm run build` (which installs backend + frontend deps, builds Vite, and pre-renders `/`, `/login`, and `/privacy` into `frontend/dist`).
 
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
 
