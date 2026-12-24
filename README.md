# MindVault

MindVault is a full-stack notes application for capturing, organizing, and searching personal notes with Google OAuth 2.0 authentication, cloud media storage, fuzzy full-text search, and a responsive dark/light interface.

## 🚀 Live Demo

- **Production:** [https://mindvault-0kwn.onrender.com](https://mindvault-0kwn.onrender.com)
- **Preview:** [https://preview-2dtv--mindvault.amplify.app/](https://preview-2dtv--mindvault.amplify.app/)

---

## Features

- **Authentication & Sessions:** Google OAuth 2.0 via Passport.js with MongoDB-backed HTTP-only sessions (`connect-mongo`, 14-day TTL) and route-level auth guards on both client and server.
- **Notes CRUD:** Create, read, edit, and delete user-scoped notes with responsive cards, optimistic list updates, and toast notifications.
- **User Profile Page (`/profile`):** View Google account details, avatar, account ID, member-since date, live vault statistics (total notes, word count, last activity), recent notes, theme preference, and sign-out controls.
- **Cloudinary Media Uploads:**
  - Upload and replace profile avatars (`400×400` face-cropped, auto-formatted/optimized) stored in `mindvault/avatars`.
  - Attach up to **5 images per note** (`JPEG`, `PNG`, `WebP`, or `GIF`, max **5 MB** each) stored in `mindvault/notes`, with client previews, cover thumbnails on note cards, and automatic Cloudinary cleanup on replace or delete.
  - Streams directly from memory via Multer (`memoryStorage`) with zero temporary disk writes.
- **Elasticsearch Search:**
  - Debounced (`300ms`) full-text search via `@elastic/elasticsearch` with `title^3` boosting, `fuzziness: "AUTO"` typo tolerance, and strict per-user filtering (`userId`).
  - Automatically syncs notes on create, update, and delete, and runs a non-blocking index creation and sync on server startup (skipping legacy unowned documents).
  - Supports manual per-user reindexing via `POST /api/notes/reindex`.
  - Gracefully falls back to escaped MongoDB `$regex` search if Elasticsearch is unconfigured or temporarily unreachable, displaying the active search engine badge in the UI.
- **Rate Limiting:** Upstash Redis sliding-window rate limiter (`100` requests per `200s`) with a dedicated `429` UI state.
- **Responsive Dark/Light UI:** Mobile-first layouts using dynamic viewport height (`100dvh`), responsive note grids (`1 → 2 → 3` columns), DaisyUI theme switching persisted in `localStorage`, and accessible navigation controls.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, React Router 7, Tailwind CSS 3, DaisyUI 4, Axios, Lucide React, React Hot Toast |
| **Backend** | Node.js, Express 4, Passport.js (`passport-google-oauth20`), Express Session, Multer |
| **Database & Caching** | MongoDB (Mongoose 9), `connect-mongo`, Upstash Redis (`@upstash/ratelimit`) |
| **Media Storage** | Cloudinary (`cloudinary` v2 SDK) |
| **Search** | Elasticsearch (`@elastic/elasticsearch`) with MongoDB fallback |
| **CI/CD & Hosting** | GitHub Actions, Render (full-stack), AWS Amplify Gen 3 (`amplify.jsonc` for static frontend builds) |

---

## Project Structure

```text
MindVault/
├── .github/
│   └── workflows/
│       └── mindvault-pipeline.yml   # CI validation & Render deploy hook
├── backend/
│   ├── src/
│   │   ├── auth/
│   │   │   └── google.js            # Passport Google OAuth 2.0 strategy
│   │   ├── config/
│   │   │   ├── cloudinary.js        # Cloudinary client & streaming upload/delete helpers
│   │   │   ├── db.js                # MongoDB connection
│   │   │   ├── elasticsearch.js     # Elasticsearch client, indexing & fuzzy search
│   │   │   └── upstash.js           # Upstash Redis rate limiter
│   │   ├── controllers/
│   │   │   ├── auth.controller.js   # Profile, avatar upload, OAuth callback & logout
│   │   │   └── notes.controller.js  # Notes CRUD, search, reindex & media lifecycle
│   │   ├── middleware/
│   │   │   ├── auth.js              # Session authentication guard
│   │   │   ├── rateLimiter.js       # Upstash rate-limit middleware
│   │   │   └── upload.js            # Multer memory upload & file validation
│   │   ├── models/
│   │   │   ├── Note.js              # Note schema (title, content, user, attachments)
│   │   │   └── User.js              # User schema (googleId, displayName, email, avatar, avatarPublicId)
│   │   ├── routes/
│   │   │   ├── authRoutes.js        # /auth routes
│   │   │   └── notesRoutes.js       # /api/notes routes
│   │   └── server.js                # Express entry point & startup ES sync
│   ├── package.json
│   └── package-lock.json
├── frontend/
│   ├── public/
│   │   └── not_found_page.avif
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx           # Responsive header, theme toggle & profile link
│   │   │   ├── NoteCard.jsx         # Note preview card with cover image & actions
│   │   │   ├── NotFoundPage.jsx     # 404 fallback page
│   │   │   └── RateLimitedUI.jsx    # 429 rate-limit banner
│   │   ├── lib/
│   │   │   ├── axios.js             # Preconfigured Axios instance (withCredentials)
│   │   │   └── utils.js             # Date formatting helper
│   │   ├── pages/
│   │   │   ├── CreatePage.jsx       # Create note with multi-image attachments
│   │   │   ├── HomePage.jsx         # Notes grid with debounced search
│   │   │   ├── LoginPage.jsx        # Google OAuth sign-in screen
│   │   │   ├── NoteDetail.jsx       # Edit note & manage image attachments
│   │   │   └── ProfilePage.jsx      # User profile, avatar upload, stats & session actions
│   │   ├── App.jsx                  # Route definitions & auth/theme bootstrap
│   │   ├── index.css                # Tailwind directives & scrollbar utilities
│   │   └── main.jsx                 # App entry point
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js               # Dev server & /api proxy
├── amplify.jsonc                    # AWS Amplify Gen 3 frontend build config
├── amplify.yml                      # Legacy Amplify Hosting config (ignored by Gen 3)
├── package.json                     # Root build & start scripts
└── README.md
```

---

## API Overview

### Auth (`/auth`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/auth/google` | Public | Starts Google OAuth 2.0 sign-in flow |
| `GET` | `/auth/google/callback` | Public | Handles OAuth callback and saves session |
| `GET` | `/auth/profile` | Session | Returns authenticated user profile (`id`, `name`, `email`, `avatar`, `createdAt`) |
| `PUT` | `/auth/avatar` | Session | Uploads a profile avatar (`multipart/form-data`, field `avatar`, max 5 MB) |
| `GET` | `/auth/logout` | Session | Logs out, destroys session, and clears session cookie |

### Notes (`/api/notes`)

All `/api/notes` endpoints require an authenticated session.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/notes` | Lists the current user's notes (newest first) |
| `GET` | `/api/notes/search?q=<query>` | Searches notes via Elasticsearch (falls back to MongoDB regex when unconfigured or unavailable) |
| `POST` | `/api/notes/reindex` | Reindexes the current user's notes into Elasticsearch |
| `GET` | `/api/notes/:id` | Fetches a single note owned by the current user |
| `POST` | `/api/notes` | Creates a note (JSON or `multipart/form-data` with up to 5 `images`) |
| `PUT` | `/api/notes/:id` | Updates a note (JSON or `multipart/form-data` with `images` and optional `removePublicIds`) |
| `DELETE` | `/api/notes/:id` | Deletes a note and removes its Cloudinary attachments and Elasticsearch document |

---

## Environment Variables

Create `backend/.env` with the following variables (do not commit `.env` to version control):

```env
# Server
PORT=5000
NODE_ENV=development
SESSION_SECRET=your_session_secret_here

# URLs
# Development: http://localhost:5173
# Production: your live frontend origin
CLIENT_URL=http://localhost:5173
CALLBACK_URL=http://localhost:5000/auth/google/callback

# Google OAuth 2.0
GOOGLE_CLIENT_ID=your_google_client_id_here
GOOGLE_CLIENT_SECRET=your_google_client_secret_here

# MongoDB
MONGO_URL=your_mongodb_connection_string_here

# Upstash Redis (Rate Limiting)
UPSTASH_REDIS_REST_URL=your_upstash_redis_url_here
UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_token_here

# Cloudinary (Profile Avatars & Note Attachments)
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name_here
CLOUDINARY_API_KEY=your_cloudinary_api_key_here
CLOUDINARY_API_SECRET=your_cloudinary_api_secret_here

# Elasticsearch (Optional — falls back to MongoDB search when unset)
ELASTICSEARCH_NODE=your_elasticsearch_url_here
ELASTICSEARCH_API_KEY=your_elasticsearch_api_key_here
ELASTICSEARCH_INDEX=mindvault-notes
# Optional basic auth alternative instead of ELASTICSEARCH_API_KEY:
# ELASTICSEARCH_USERNAME=elastic
# ELASTICSEARCH_PASSWORD=your_password_here
```

> **Note:** Uploads return `503` with a clear configuration message if `CLOUDINARY_*` variables are unset. Search continues to work seamlessly via MongoDB when `ELASTICSEARCH_NODE` is empty.

---

## Local Development

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Ashutoshmore24/MindVault.git
   cd MindVault
   ```

2. **Configure environment variables:**
   Create `backend/.env` using the template above.

3. **Install dependencies:**
   ```bash
   npm install --prefix backend
   npm install --prefix frontend
   ```

4. **Start the backend (port `5000`):**
   ```bash
   npm run dev --prefix backend
   ```
   On startup, the backend connects to MongoDB and, if `ELASTICSEARCH_NODE` is configured, automatically creates the `mindvault-notes` index and syncs existing owned notes in the background.

5. **Start the frontend (port `5173`):**
   ```bash
   npm run dev --prefix frontend
   ```

6. Open `http://localhost:5173`.

### Useful Scripts

| Command | Description |
| --- | --- |
| `npm run build` | Installs backend & frontend deps and builds the frontend into `frontend/dist` |
| `npm start` | Starts the Express backend (serves `frontend/dist` when `NODE_ENV=production`) |
| `npm run lint --prefix frontend` | Runs ESLint across frontend source files |

---

## Deployment & CI/CD

- **GitHub Actions** ([mindvault-pipeline.yml](.github/workflows/mindvault-pipeline.yml)): On pushes and pull requests targeting `main`, validates the frontend build/lint and backend configuration, then triggers the Render deploy hook on pushes to `main`.
- **Render:** Hosts the Express backend and serves the compiled Vite bundle (`frontend/dist`) in production. Set all required environment variables from the template above in your Render service settings.
- **AWS Amplify Gen 3:** Configured via [amplify.jsonc](amplify.jsonc) (`output_directory: "frontend/dist"`, `spa_fallback: "/index.html"`). Note that when hosting the frontend on a separate origin from the backend, configure reverse-proxy routes for `/api` and `/auth` (or adjust `BASE_URL` / `GOOGLE_AUTH_URL` and CORS/cookie settings accordingly).

---

## License

ISC — see [package.json](package.json).

Made by [Ashutosh More](https://github.com/Ashutoshmore24).
