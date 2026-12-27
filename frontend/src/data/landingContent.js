export const LANDING_META = {
  title: "MindVault — Smart Note-Taking, AI Summaries & Instant Search",
  description:
    "Capture ideas in Markdown or voice, attach images, generate Gemini AI summaries, polish grammar, and find any note fast with typo-tolerant search.",
  eyebrow: "Smart, private note-taking workspace",
  headline: "Your second brain, built like a vault.",
  subheadline:
    "Write in rich Markdown, record voice notes, summarize with Gemini AI, and search every thought—even with typos—in one fast, distraction-free workspace.",
};

export const LANDING_BENTO_FEATURES = [
  {
    id: "markdown-editor",
    title: "Rich Markdown Editor",
    description:
      "Format notes with headings, interactive checklists, tables, blockquotes, links, and fenced code blocks. Switch between Write, Split, and Preview modes in a click.",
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
      "Condense long meeting notes, study plans, and drafts into crisp key takeaways with Gemini AI so you can review everything in seconds.",
    badge: "Gemini AI",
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
    title: "Typo-Tolerant Search",
    description:
      "Find notes fast with Elasticsearch fuzzy search—even if you mistype a word. Automatically falls back to standard MongoDB search when needed.",
    badge: "Elasticsearch",
    size: "third",
  },
  {
    id: "image-attachments",
    title: "Image Attachments",
    description:
      "Attach up to 5 images per note (5 MB each, 15 MB total per upload) via Cloudinary with instant cover previews inside your vault.",
    badge: "Up to 5 / note",
    size: "third",
  },
  {
    id: "archive-trash",
    title: "Pin, Archive & Recycle Bin",
    description:
      "Pin essentials to the top, archive older projects out of sight without deleting them, and restore accidentally trashed notes anytime.",
    badge: "Full control",
    size: "third",
  },
];

export const AI_TYPING_DEMO = {
  sourceLabel: "Weekly Product Sync — 420 words",
  summaryLines: [
    "• Ship the onboarding checklist before next Friday's release.",
    "• Prioritize mobile search latency over custom theme presets.",
    "• Start exports with clean JSON; add Markdown archive later.",
  ],
};

export const LANDING_SHOWCASES = [
  {
    id: "showcase-editor",
    eyebrow: "Rich Markdown Editor",
    title: "Write raw Markdown. See the finished note side by side.",
    description:
      "Draft structured study plans, technical snippets, and interactive checklists without leaving the keyboard. Split view keeps your source and live preview aligned while you work.",
    bullets: [
      "Formatting toolbar for headings, bold, code blocks, lists, and checklists",
      "Toggle Write, Split, or Preview instantly on desktop or mobile",
      "Suggest Title and Fix Grammar controls right above the editor",
    ],
    image: "/screenshots/editor-split.webp",
    width: 1920,
    height: 1200,
    alt: "MindVault Rich Markdown Editor in split view showing Markdown source on the left and live rendered headings, checklists, and code block on the right",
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
    alt: "MindVault note detail view showing a Gemini AI Summary card above a formatted React debounce hook code snippet",
    portrait: false,
  },
  {
    id: "showcase-search",
    eyebrow: "Instant Fuzzy Search",
    title: "Misspell a word. Still find the exact note.",
    description:
      "Debounced Elasticsearch queries match titles and body content with typo tolerance—so typing “ramn” surfaces your ramen recipe immediately, with the active search engine badge shown transparently.",
    bullets: [
      "Cached user-scoped filters exclude archived and deleted notes",
      "Single-hop index results keep card rendering snappy",
      "Automatic fallback to MongoDB search if Elasticsearch is unavailable",
    ],
    image: "/screenshots/search-typo.webp",
    width: 1920,
    height: 1200,
    alt: "MindVault typo-tolerant search showing query 'ramn' matching the Spicy Miso Ramen Recipe with the Elasticsearch badge",
    portrait: false,
  },
  {
    id: "showcase-mobile",
    eyebrow: "Mobile Ready",
    title: "Capture and browse effortlessly from your phone.",
    description:
      "The responsive dark and light workspace pairs a quick-capture plus button with a slide-down mobile menu for Notes, Profile, Archive, Recycle Bin, theme switching, and Sign Out.",
    bullets: [
      "Clean hamburger drawer with Escape and click-outside dismissal",
      "16px mobile form inputs prevent unintended browser zoom",
      "Instant light and dark mode switching without reloading the page",
    ],
    image: "/screenshots/mobile-dashboard.webp",
    width: 780,
    height: 1688,
    alt: "MindVault mobile dashboard at 390x844 showing the hamburger menu button, search bar, and pinned note cards in dark theme",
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
      "Pin active priorities to the top, archive completed projects out of view, and keep deleted notes safe in the Recycle Bin.",
  },
  {
    number: "03",
    title: "Find",
    description:
      "Locate anything in milliseconds with typo-tolerant Elasticsearch search, Load More browsing, or your saved AI summaries.",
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
      "HttpOnly SameSite=Lax sessions (Secure in production) plus rolling 24-hour per-user quotas protect accounts and media storage.",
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
      "Yes. You can create an account, write unlimited text notes in Markdown, pin, archive, search, summarize with AI, and export your data for free. Fair rolling 24-hour usage limits apply to emails, AI actions, and image uploads.",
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
      "MindVault uses Elasticsearch fuzzy matching to find relevant notes even with typos in the title or body. If Elasticsearch is temporarily unavailable, search falls back automatically to standard MongoDB matching.",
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
