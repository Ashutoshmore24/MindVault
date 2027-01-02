export const LANDING_META = {
  title: "MindVault — Smart Note-Taking, AI Summaries & Instant Search",
  description:
    "Capture ideas in Markdown or voice, organize in a clean Masonry vault with tags, ask your notes with RAG, summarize with Gemini AI, and search fast with MongoDB Atlas Search.",
  eyebrow: "Smart, private note-taking workspace",
  headline: "Your second brain, built like a vault.",
  subheadline:
    "Write in rich Markdown, record voice notes, organize in a crisp Masonry vault with tags, ask your notes with Gemini, and search every thought—even with typos.",
};

export const LANDING_BENTO_FEATURES = [
  {
    id: "markdown-editor",
    title: "Rich Markdown Editor",
    description:
      "Format notes with headings, interactive checklists, tables, blockquotes, links, and fenced code blocks. Switch between Write, Split, and Preview modes—and export as Markdown or PDF.",
    badge: "Write · Split · Preview",
    size: "wide",
  },
  {
    id: "voice-to-note",
    title: "Voice-to-Note",
    description:
      "Record ideas right inside the editor and transcribe them directly into your note with Gemini—no copy-pasting from separate recorder apps.",
    badge: "Audio to Text",
    size: "medium",
  },
  {
    id: "ai-summaries",
    title: "One-Click AI Summaries",
    description:
      "Condense long meeting notes, study plans, and drafts into crisp key takeaways with Gemini AI, or chat with your vault using Ask Your Notes (RAG) with cited source links.",
    badge: "Gemini AI · RAG",
    size: "half",
    hasTypingDemo: true,
  },
  {
    id: "grammar-and-titles",
    title: "Grammar Fix & Title Suggestions",
    description:
      "Clean up spelling and grammar across both title and content together with instant Undo, or generate a fitting title straight from your note body.",
    badge: "With Undo",
    size: "half",
  },
  {
    id: "fuzzy-search",
    title: "Atlas Search & Smart AI Search",
    description:
      "Find notes fast with typo-tolerant MongoDB Atlas Search, or toggle Smart AI Search (Gemini Embedding 2 + Vector Search) to search by meaning with automatic fallback.",
    badge: "Atlas + Vector",
    size: "third",
  },
  {
    id: "image-attachments",
    title: "Image Attachments",
    description:
      "Attach up to 5 images per note (5 MB each, 15 MB total per upload) via Cloudinary with full-bleed cover previews inside your Masonry vault.",
    badge: "Up to 5 / note",
    size: "third",
  },
  {
    id: "archive-trash",
    title: "Tags, Pin, Archive & Recycle Bin",
    description:
      "Organize with up to 5 tags per note, sort and combine filters, pin essentials to the top, archive older projects, and restore trashed notes anytime.",
    badge: "Full control",
    size: "third",
  },
];

export const AI_TYPING_DEMO = {
  sourceLabel: "Weekly Product Sync — 420 words",
  summaryLines: [
    "• Ship the onboarding checklist before next Friday's release.",
    "• Prioritize mobile search latency over custom theme presets.",
    "• Keep Markdown & PDF note exports crisp in both themes.",
  ],
};

export const LANDING_SHOWCASES = [
  {
    id: "showcase-editor",
    eyebrow: "Rich Markdown Editor",
    title: "Write raw Markdown. See the finished note side by side.",
    description:
      "Draft structured study plans, technical snippets, and interactive checklists without leaving the keyboard. Split view keeps your source and live preview aligned, with one-click Markdown and PDF downloads.",
    bullets: [
      "Formatting toolbar for headings, bold, code blocks, lists, and checklists",
      "Toggle Write, Split, or Preview instantly with local draft autosave",
      "Voice-to-Note, Suggest Title, and Fix Grammar controls right in the editor",
    ],
    image: "/screenshots/editor-split.webp",
    width: 1920,
    height: 1200,
    alt: "MindVault Rich Markdown Editor in split view showing Markdown source on the left, live rendered headings, checklists, and code block on the right, and the AI Summary card above",
    portrait: false,
  },
  {
    id: "showcase-ask",
    eyebrow: "Ask Your Notes (RAG)",
    title: "Ask in plain English. Get grounded answers with sources.",
    description:
      "Retrieve your top matching note sections using Gemini Embedding 2 and MongoDB Atlas Vector Search. Answers stay strictly grounded in your notes (plus MindVault's Privacy Policy) and link directly to the cited source.",
    bullets: [
      "Session-scoped retrieval ensures your notes are strictly isolated",
      "Follow-up questions rewrite automatically via an unstored ~2,000-token window",
      "Refuses with zero links when notes don't contain the answer (25 asks / 24h)",
    ],
    image: "/screenshots/ask-ai.webp",
    width: 1920,
    height: 1200,
    alt: "MindVault Ask Your Notes chat interface displaying a grounded answer about Product Sync decisions with a cited link to the source note and the floating pill navbar",
    portrait: false,
  },
  {
    id: "showcase-summary",
    eyebrow: "Gemini AI Summaries",
    title: "Distill long notes into scannable takeaways.",
    description:
      "Open any note and click Summarize Note to save a concise AI-generated summary right above the content. Regenerate whenever your draft evolves, or filter your vault to summarized notes only.",
    bullets: [
      "Saved alongside your note with last-updated timestamp",
      "Indeterminate progress bar while Gemini generates the summary",
      "Dedicated Summarized Notes shortcut from your Profile page",
    ],
    image: "/screenshots/ai-summary.webp",
    width: 1920,
    height: 1200,
    alt: "MindVault note detail view showing the saved AI Summary card above a formatted React useDebounce hook code block",
    portrait: false,
  },
  {
    id: "showcase-search",
    eyebrow: "Atlas Search & Smart AI Search",
    title: "Misspell a word. Still find the exact note.",
    description:
      "Debounced MongoDB Atlas Search queries match titles, tags, and body content with typo tolerance—so typing “ramn” surfaces your ramen recipe right away, with zero separate third-party search service. Toggle Smart AI Search inside the bar whenever you want semantic matching.",
    bullets: [
      "Real-time indexing inside MongoDB Atlas with user-scoped filters",
      "Integrated Smart AI Search pill powered by vector embeddings (30 / 24h)",
      "Automatic fallback to standard MongoDB matching if an index is unavailable",
    ],
    image: "/screenshots/search-typo.webp",
    width: 1920,
    height: 1200,
    alt: "MindVault typo-tolerant search showing query 'ramn' matching the Spicy Miso Ramen Recipe card with the Atlas Search badge and redesigned toolbar",
    portrait: false,
  },
  {
    id: "showcase-mobile",
    eyebrow: "Mobile Ready",
    title: "Capture and browse effortlessly from your phone.",
    description:
      "The responsive workspace pairs a floating pill header, combined Filters popover, and Masonry single-column feed with a fixed bottom navigation bar for Notes, Ask AI, Search, and Account—plus a full-height slide-over sidebar.",
    bullets: [
      "Bottom tab bar for one-thumb navigation to Notes, Ask AI, Search, and Account",
      "Slide-over hamburger sidebar with theme switch, Archive, Recycle Bin, and Sign Out",
      "Instant dark and light mode switching without reloading the page",
    ],
    image: "/screenshots/mobile-dashboard.webp",
    width: 780,
    height: 1688,
    alt: "MindVault mobile dashboard at 390x844 showing floating pill header, Smart search bar, Sort and Filters pills, Masonry note cards, and fixed bottom navigation bar",
    portrait: true,
  },
];

export const LANDING_STEPS = [
  {
    number: "01",
    title: "Capture",
    description:
      "Start a note in Markdown, dictate with Voice-to-Note, attach images, or polish drafts with Fix Grammar and Suggest Title.",
  },
  {
    number: "02",
    title: "Organize",
    description:
      "Tag and pin priorities inside your Masonry vault, archive completed projects, and keep deleted notes safe in the Recycle Bin.",
  },
  {
    number: "03",
    title: "Find & Ask",
    description:
      "Locate anything with typo-tolerant Atlas Search, toggle Smart AI Search for meaning-based hits, or chat via Ask Your Notes.",
  },
];

export const LANDING_SECURITY = [
  {
    title: "Strict Email Verification",
    description:
      "Email/password accounts must verify ownership via a Brevo verification link before signing in.",
  },
  {
    title: "Hashed Single-Use Tokens",
    description:
      "Verification and reset tokens are stored only as SHA-256 hashes. Reset links expire in 30 minutes and lock after 3 failed attempts.",
  },
  {
    title: "Session Revocation on Reset",
    description:
      "Resetting your password signs out all active sessions; changing it from Profile revokes other devices while keeping yours logged in.",
  },
  {
    title: "Scoped Cookies & Rate Limits",
    description:
      "HttpOnly SameSite=Lax sessions (Secure in production) plus rolling 24-hour per-user quotas protect accounts, AI usage, and storage.",
  },
  {
    title: "Full Data Export",
    description:
      "Download your profile and every note—including Recycle Bin items—as a clean JSON file from Profile anytime.",
  },
  {
    title: "5-Day Deletion Grace Period",
    description:
      "Deleting your account schedules permanent removal 5 days out. Sign back in during that window to cancel automatically.",
  },
];

export const LANDING_FAQ = [
  {
    question: "Is MindVault free to use?",
    answer:
      "Yes. You can create an account, write unlimited text notes in Markdown, tag, pin, archive, search, summarize with AI, and export your data for free. Fair rolling 24-hour usage limits apply to emails, AI actions, Ask Your Notes (25/day), Smart AI Search (30/day), and image uploads.",
  },
  {
    question: "Which sign-in methods does MindVault support?",
    answer:
      "You can sign in with email and password (requires email verification before first sign-in), Google OAuth, or GitHub OAuth.",
  },
  {
    question: "How does Voice-to-Note work?",
    answer:
      "Click the Voice button inside the Rich Markdown Editor to record audio directly in your browser. MindVault transcribes the recording with Gemini and inserts the text into your note draft.",
  },
  {
    question: "What happens if I misspell something in search?",
    answer:
      "MindVault uses MongoDB Atlas Search fuzzy matching to find relevant notes even with typos in the title, tags, or body. You can also toggle Smart AI Search for meaning-based vector search or use Ask Your Notes to get cited answers directly from your vault. If an index is unavailable, search falls back automatically to standard MongoDB matching.",
  },
  {
    question: "What are the image attachment limits?",
    answer:
      "You can attach up to 5 images per note (JPEG, PNG, WebP, or GIF), up to 5 MB per image and 15 MB total per upload. Rolling daily limits allow 5 notes with new image uploads and 3 avatar uploads per 24 hours.",
  },
  {
    question: "Can I recover deleted notes or cancel account deletion?",
    answer:
      "Yes. Deleting a note moves it to the Recycle Bin, where you can restore it anytime or delete it permanently. Deleting your entire account starts a 5-day grace period—sign back in before it ends to cancel automatically.",
  },
];
