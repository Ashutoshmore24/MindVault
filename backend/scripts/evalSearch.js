import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Note from '../src/models/Note.js';
import NoteChunk from '../src/models/NoteChunk.js';
import { EMBEDDING_MODEL, embed } from '../src/utils/embed.js';
import { chunkNote, computeNoteContentHash } from '../src/utils/chunker.js';
import { VECTOR_INDEX_DEFINITION, DEFAULT_RAG_MIN_SCORE } from '../src/utils/vectorSearch.js';
import { getElasticsearchClient, getNotesIndexName } from '../src/config/elasticsearch.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const DEV_DB_NAME = 'mindvault_rag_dev';
const VECTOR_INDEX_NAME = process.env.RAG_VECTOR_INDEX?.trim() || 'vector_index';
const TEMP_ES_INDEX = 'mindvault-rag-eval-temp';
const USER_A_EMAIL = 'rag-eval-a@dev.local';
const USER_B_EMAIL = 'rag-eval-b@dev.local';

// 30 realistic unrelated dummy notes
export const DUMMY_NOTES = [
  { title: 'Spicy Miso Ramen Recipe', tags: ['cooking', 'recipe'], content: 'Simmer dashi broth with ginger, garlic, and scallions for 20 minutes. Whisk in red miso paste off the heat so the flavor stays bright. Top with jammy eggs, toasted sesame oil, nori sheets, and sliced mushrooms.' },
  { title: 'Kyoto Five-Day Travel Itinerary', tags: ['travel', 'japan'], content: 'Day 1: Arashiyama bamboo grove at sunrise and Tenryu-ji temple. Day 2: Fushimi Inari hike early to beat crowds, then Nishiki Market. Day 3: Philosopher Path and Kiyomizu-dera. Book Shinkansen tickets two weeks ahead.' },
  { title: 'Push Pull Legs Workout Split', tags: ['fitness', 'gym'], content: 'Push day: barbell bench press 4x6, overhead press 3x8, lateral raises 3x15. Pull day: weighted pull-ups 4x6, barbell row 4x8, face pulls 3x15. Leg day: back squat 4x5, Romanian deadlift 3x8, walking lunges.' },
  { title: 'Sourdough Starter Feeding Schedule', tags: ['baking'], content: 'Feed starter at a 1:2:2 ratio using unbleached bread flour and filtered lukewarm water. Keep on the counter if baking twice a week, or store in the fridge and revive with two feedings before mixing dough.' },
  { title: 'React Custom Debounce Hook', tags: ['react', 'code'], content: 'Wrap a setTimeout inside useEffect that updates a debounced value after 300 ms and clears the previous timer on cleanup. Prevents excessive API calls when typing into a search input box.' },
  { title: 'Atomic Habits Book Summary', tags: ['books'], content: 'Small 1 percent daily improvements compound dramatically over a year. Focus on identity-based habits, redesign your environment to make good cues obvious, and track streaks without breaking the chain twice.' },
  { title: 'Balcony Herb Garden Plan', tags: ['gardening'], content: 'Basil, rosemary, and mint need 6 hours of sunlight daily. Use terracotta pots with drainage holes and avoid overwatering basil leaves at night to prevent fungal spots.' },
  { title: 'Monthly Grocery Budget Breakdown', tags: ['finance'], content: 'Allocate 35 percent to fresh produce and proteins, 25 percent to pantry staples like rice and oats, 15 percent to dairy, and save the remaining buffer for bulk olive oil or coffee beans.' },
  { title: 'Guitar Chord Progressions in G Major', tags: ['music'], content: 'Common pop progression: G, D, Em, C. Practice clean transitions using a metronome at 72 BPM before strumming eighth-note patterns. Try adding Cadd9 for a warmer acoustic voicing.' },
  { title: 'Espresso Dial-In Log', tags: ['coffee'], content: 'Dose 18g medium-dark roast, yield 36g in 28 seconds at 93C. If sour and fast, grind two clicks finer. If bitter and astringent, coarsen slightly or drop brew temperature by one degree.' },
  { title: 'Car Maintenance Checklist', tags: ['auto'], content: 'Check tire pressure every 30 days, replace engine oil every 8000 km, inspect wiper blades before monsoon season, and rotate tires at every second service interval.' },
  { title: 'Portrait Photography Lighting Notes', tags: ['photo'], content: 'Place a softbox 45 degrees off-axis slightly above eye level for Rembrandt lighting. Shoot at f/2.8 with 85mm lens and expose carefully so bright highlights in the image do not clip.' },
  { title: 'PostgreSQL Indexing Basics', tags: ['database', 'sql'], content: 'B-tree indexes speed up equality and range queries. Use composite indexes ordered by equality columns first, then range columns. Run EXPLAIN ANALYZE to catch unexpected sequential scans.' },
  { title: 'Docker Compose Local Dev Tip', tags: ['devops'], content: 'Use named volumes for node_modules inside containers to avoid host OS binary conflicts. Set healthcheck probes so dependent services wait until the database port is actually ready.' },
  { title: 'Sunday Meal Prep Plan', tags: ['cooking'], content: 'Roast two trays of sweet potatoes and broccoli at 200C for 25 minutes. Cook quinoa in vegetable stock and grill marinated chicken thighs. Portion into glass containers for four lunches.' },
  { title: 'Beginner Chess Opening Principles', tags: ['chess'], content: 'Control the center with pawns, develop knights before bishops, castle early to protect the king, and avoid moving the same piece twice during the opening unless forced.' },
  { title: 'Houseplant Propagation Guide', tags: ['plants'], content: 'Snip pothos vines just below a node and place in a glass jar of clean room-temperature water. Refresh the water every five days and pot into soil once roots reach 4 cm.' },
  { title: 'SQL Window Functions Cheat Sheet', tags: ['sql', 'code'], content: 'Use ROW_NUMBER() for deduplication, RANK() when ties should share positions, and LAG()/LEAD() to compare current rows against prior days without expensive self-joins.' },
  { title: 'Half Marathon Taper Week', tags: ['running'], content: 'Cut weekly mileage by 40 percent during race week. Keep two short shakeout jogs with strides, prioritize eight hours of sleep, and load simple carbohydrates two days prior.' },
  { title: 'Spanish Travel Phrases', tags: ['language', 'travel'], content: 'Donde esta la estacion de tren? Una mesa para dos, por favor. Cuanto cuesta esto? La cuenta, por favor. Habla mas despacio, por favor.' },
  { title: 'Mechanical Keyboard Switch Notes', tags: ['hardware'], content: 'Tactile switches provide a subtle bump suited for long typing sessions. Linear switches feel smooth for gaming. Lubing stabilizers removes rattle on the spacebar and enter keys.' },
  { title: 'Minimalist Packing List', tags: ['travel'], content: 'Three merino tees, two versatile pants, one packable rain shell, universal power adapter, compact toiletry pouch, and a light daypack that fits under airplane seats.' },
  { title: 'CSS Grid Layout Patterns', tags: ['css', 'frontend'], content: 'Use repeat(auto-fit, minmax(260px, 1fr)) for responsive card grids without media queries. Pair gap with min-width: 0 on grid children to prevent text overflow.' },
  { title: 'Camping Gear Inspection', tags: ['outdoors'], content: 'Seal tent seams before wet trips, test headlamp batteries, check stove fuel canister weight, and pack extra guy lines plus a compact first-aid kit.' },
  { title: 'Film Watchlist 2026', tags: ['movies'], content: 'Rewatch Memories of Murder, Parasite, Blade Runner 2049, Arrival, and Spirited Away. Add In the Mood for Love and Drive My Car for quiet weekend evenings.' },
  { title: 'Podcast Episode Ideas', tags: ['creative'], content: 'Episode 1: Why small side projects beat massive unfinished rewrites. Episode 2: Lessons from debugging flaky production timeouts. Episode 3: Designing calm software interfaces.' },
  { title: 'Home Office Cable Management', tags: ['diy'], content: 'Mount a metal under-desk raceway tray for the power strip, bundle monitor cables with velcro ties, and route charging cords along the rear leg with adhesive clips.' },
  { title: 'Pancake Batter Ratios', tags: ['cooking', 'baking'], content: 'Mix 1.5 cups flour, 2 tsp baking powder, 1 tbsp sugar, pinch of salt, 1.25 cups milk, 1 egg, and 3 tbsp melted butter. Rest batter 10 minutes before ladling onto a medium griddle.' },
  { title: 'Git Interactive Rebase Notes', tags: ['git', 'code'], content: 'Run git rebase -i HEAD~4 to squash fixup commits before opening a pull request. Use git push --force-with-lease instead of plain --force so teammate commits stay protected.' },
  { title: 'Sleep Hygiene Routine', tags: ['health'], content: 'Dim overhead lights 90 minutes before bed, avoid caffeine after 2 PM, keep bedroom temperature around 19C, and leave the phone charging outside arms reach overnight.' },
];

// 10 overlapping notes sharing MindVault vocabulary (privacy, auth, cookies, AI, images, backups, deletion, forms)
export const OVERLAPPING_NOTES = [
  { title: 'Personal Password Manager Tips', tags: ['security', 'passwords'], content: 'Use Bitwarden with a long passphrase and enable hardware key 2FA. Rotate banking passwords annually and never reuse the same email login credentials across shopping websites.' },
  { title: 'Browser Privacy & Cookie Settings', tags: ['privacy', 'browser'], content: 'Block third-party tracking cookies in Firefox Enhanced Tracking Protection. Clear site data and localStorage periodically on shared laptops so saved tabs and sessions stay private.' },
  { title: 'Comparing Cloud Photo Backup Apps', tags: ['photos', 'cloud'], content: 'Google Photos compresses large pictures on storage saver mode, while Immich lets you self-host raw images on a home NAS with automatic album backups and face tagging.' },
  { title: 'Whisper Voice Memo Workflow', tags: ['voice', 'audio'], content: 'Record walking thoughts on iPhone Voice Memos, export the m4a recording, and transcribe locally on laptop using whisper.cpp so sensitive personal recordings stay offline on disk.' },
  { title: 'End-to-End Encryption Study Notes', tags: ['crypto', 'security'], content: 'Signal and Proton Drive encrypt data on the client device before uploading, meaning the server only stores ciphertext and cannot read user messages or documents.' },
  { title: 'GitHub OAuth App Setup Checklist', tags: ['oauth', 'backend'], content: 'Register callback URLs for both localhost and production domains. Request minimal scopes like user:email, verify state parameters against CSRF, and keep client secrets inside environment variables.' },
  { title: 'Email Deliverability Notes (SPF & DKIM)', tags: ['email'], content: 'Configure SPF, DKIM, and DMARC DNS records before sending transactional sign-up or reset emails so links do not land in spam folders. Monitor daily bounce rates and sender reputation.' },
  { title: 'Deleting Old Online Accounts Checklist', tags: ['privacy'], content: 'Before closing an old social media or cloud account, download your archive export in ZIP or JSON format, revoke linked logins, and note whether the platform waits 30 days before final purge.' },
  { title: 'Writing Effective User Feedback Surveys', tags: ['product'], content: 'Keep Google Forms short (under 5 questions), mix one open-ended suggestion box with simple rating scales, and avoid collecting email addresses unless the respondent asks for a reply.' },
  { title: 'LLM API Pricing & Data Policies', tags: ['ai'], content: 'Free inference tiers often allow providers to log prompts and review responses to improve models. Paid business endpoints typically offer zero-data-retention guarantees and higher RPM quotas.' },
];

// 10 extra unanswerable questions (mix of out-of-domain and tricky in-domain MindVault questions)
export const EXTRA_UNANSWERABLE_QUESTIONS = [
  { question: 'Does MindVault support offline editing without internet?', expected: null },
  { question: 'Can I import my old Notion pages directly into MindVault?', expected: null },
  { question: 'Is there a desktop app for Windows or macOS?', expected: null },
  { question: 'Can I lock a single note with its own PIN or passcode?', expected: null },
  { question: 'Does MindVault keep version history of previous edits?', expected: null },
  { question: 'What is the weather forecast for Mumbai tomorrow?', expected: null },
  { question: 'Who won the FIFA World Cup in 2022?', expected: null },
  { question: 'How do I boil a soft-boiled egg for exactly six minutes?', expected: null },
  { question: 'What is my credit card billing date?', expected: null },
  { question: 'Can I schedule reminders or push notifications for a note?', expected: null },
];

// Unique User B notes for strict two-user isolation verification
const USER_B_NOTES = [
  { title: 'Cobalt Submarine Blueprint Secret', tags: ['cobalt'], content: 'Ultra unique passphrase ZEPHYR-9942-COBALT for internal project launch schedule and private budget review.' },
  { title: 'User B Private Tax Filing 2026', tags: ['tax'], content: 'Personal accountant meeting for User B tax deductions, investment dividends, and PAN reference details.' },
  { title: 'User B Birthday Gift List', tags: ['gifts'], content: 'Surprise gift ideas for Mom: ceramic teapot, wool scarf, and botanical illustration hardcover book.' },
];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const parseArgs = (argv) => {
  const args = {
    testFile: path.resolve(__dirname, 'rag-test-set.json'),
    rpm: Number.parseInt(process.env.GEMINI_EMBED_MAX_RPM || '80', 10),
    saveReport: '',
    minScore: DEFAULT_RAG_MIN_SCORE,
    keepTempEs: false,
  };
  for (const raw of argv) {
    if (raw.startsWith('--file=')) args.testFile = path.resolve(raw.slice('--file='.length));
    else if (raw.startsWith('--rpm=')) args.rpm = Math.max(1, Number.parseInt(raw.slice('--rpm='.length), 10) || 80);
    else if (raw.startsWith('--report=')) args.saveReport = path.resolve(raw.slice('--report='.length));
    else if (raw.startsWith('--min-score=')) args.minScore = Number.parseFloat(raw.slice('--min-score='.length)) || DEFAULT_RAG_MIN_SCORE;
    else if (raw === '--keep-temp-es') args.keepTempEs = true;
  }
  return args;
};

const hasModelFilterField = (idxDoc) => {
  const fields = idxDoc?.latestDefinition?.fields || [];
  return fields.some((f) => f.type === 'filter' && f.path === 'model');
};

async function ensureAtlasVectorIndex() {
  const col = NoteChunk.collection;
  const existing = await col.listSearchIndexes(VECTOR_INDEX_NAME).toArray().catch(() => []);

  if (existing.length === 0) {
    console.log(`Creating Atlas Vector Search index "${VECTOR_INDEX_NAME}" on ${mongoose.connection.name}.notechunks...`);
    await col.createSearchIndex({
      name: VECTOR_INDEX_NAME,
      type: 'vectorSearch',
      definition: VECTOR_INDEX_DEFINITION,
    });
  } else if (!hasModelFilterField(existing[0])) {
    console.log(`Updating Atlas Vector Search index "${VECTOR_INDEX_NAME}" to add "model" filter field...`);
    await col.updateSearchIndex(VECTOR_INDEX_NAME, VECTOR_INDEX_DEFINITION);
    // Allow Atlas a brief moment to begin rebuilding before polling status
    await sleep(5000);
  } else {
    console.log(`Found existing Atlas Vector Search index "${VECTOR_INDEX_NAME}" (status=${existing[0].status}, queryable=${existing[0].queryable}).`);
  }

  // Wait up to 3 minutes for index to become READY & queryable with the model filter field
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const indexes = await col.listSearchIndexes(VECTOR_INDEX_NAME).toArray();
    const idx = indexes.find((i) => i.name === VECTOR_INDEX_NAME);
    if (idx && (idx.status === 'READY' || idx.queryable === true) && hasModelFilterField(idx)) {
      console.log(`Atlas Vector Search index "${VECTOR_INDEX_NAME}" is READY with user + model filters.`);
      return true;
    }
    console.log(`Waiting for Atlas Vector Search index... (status=${idx?.status || 'UNKNOWN'}, hasModelFilter=${hasModelFilterField(idx)})`);
    await sleep(5000);
  }
  throw new Error(`Timed out waiting for Atlas Vector Search index "${VECTOR_INDEX_NAME}" to become READY.`);
}

async function runRealVectorSearch(userId, queryVector, { limit = 5, numCandidates = 100 } = {}) {
  const hits = await NoteChunk.aggregate([
    {
      $vectorSearch: {
        index: VECTOR_INDEX_NAME,
        path: 'embedding',
        queryVector,
        numCandidates,
        limit: 20,
        filter: { user: userId, model: EMBEDDING_MODEL },
      },
    },
    {
      $project: {
        user: 1,
        noteId: 1,
        model: 1,
        text: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ]);

  const safeHits = hits.filter((h) => h.model === EMBEDDING_MODEL);
  const seen = new Set();
  const deduped = [];
  for (const h of safeHits) {
    const id = String(h.noteId);
    if (seen.has(id)) continue;
    seen.add(id);
    deduped.push(h);
    if (deduped.length >= limit) break;
  }
  return { rawHits: safeHits, topNotes: deduped };
}

async function runMongoExactKeyword(userId, question) {
  const regex = new RegExp(escapeRegex(question.trim()), 'i');
  const hits = await Note.find({
    user: userId,
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
    $or: [{ title: regex }, { content: regex }, { tags: regex }],
  })
    .select('title')
    .limit(5)
    .lean();
  return hits.map((n) => n.title);
}

async function runMongoTokenKeyword(userId, question) {
  const stopWords = new Set(['can', 'are', 'the', 'for', 'how', 'what', 'when', 'where', 'which', 'will', 'does', 'with', 'that', 'this', 'from', 'into', 'your', 'about', 'after', 'stay', 'kept', 'send', 'get', 'put', 'use', 'did', 'not', 'any', 'there', 'here']);
  const tokens = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
  if (tokens.length === 0) return [];

  const notes = await Note.find({
    user: userId,
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
  })
    .select('title content tags')
    .lean();

  return notes
    .map((n) => {
      const hay = `${n.title} ${n.content} ${(n.tags || []).join(' ')}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
      return { title: n.title, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, 5)
    .map((r) => r.title);
}

async function runTempElasticsearchEval(userId, notes, answerableQuestions, keepTempEs) {
  const client = getElasticsearchClient();
  if (!client) {
    return { status: 'untested', reason: 'Elasticsearch is not configured.' };
  }
  const prodIndex = getNotesIndexName();
  if (TEMP_ES_INDEX === prodIndex) {
    return { status: 'untested', reason: 'Refusing to use production ES index name.' };
  }

  try {
    const exists = await client.indices.exists({ index: TEMP_ES_INDEX });
    if (exists) {
      await client.indices.delete({ index: TEMP_ES_INDEX });
    }
    // Serverless-safe create (mappings only, no number_of_shards)
    await client.indices.create({
      index: TEMP_ES_INDEX,
      mappings: {
        properties: {
          userId: { type: 'keyword' },
          isDeleted: { type: 'boolean' },
          isArchived: { type: 'boolean' },
          title: { type: 'text' },
          content: { type: 'text' },
          tags: { type: 'text', fields: { keyword: { type: 'keyword' } } },
        },
      },
    });

    const ops = notes.flatMap((n) => [
      { index: { _index: TEMP_ES_INDEX, _id: String(n._id) } },
      {
        userId: String(n.user),
        isDeleted: false,
        isArchived: false,
        title: n.title,
        content: n.content,
        tags: n.tags || [],
      },
    ]);
    await client.bulk({ refresh: true, operations: ops });

    let top1 = 0;
    let top3 = 0;
    let top5 = 0;
    const missesTop5 = [];

    for (const q of answerableQuestions) {
      const resp = await client.search({
        index: TEMP_ES_INDEX,
        size: 5,
        _source: ['title'],
        query: {
          bool: {
            filter: [
              { term: { userId: String(userId) } },
              { term: { isDeleted: false } },
            ],
            must: [
              {
                multi_match: {
                  query: q.question,
                  fields: ['title^3', 'tags^2', 'content'],
                  fuzziness: 'AUTO',
                  prefix_length: 1,
                  max_expansions: 30,
                },
              },
            ],
          },
        },
      });
      const titles = (resp.hits?.hits || []).map((h) => h._source?.title || '');
      const rank = titles.indexOf(q.expected);
      if (rank === 0) top1 += 1;
      if (rank >= 0 && rank < 3) top3 += 1;
      if (rank >= 0 && rank < 5) top5 += 1;
      else missesTop5.push({ question: q.question, expected: q.expected, got: titles });
    }

    return {
      status: 'tested',
      tempIndex: TEMP_ES_INDEX,
      top1: `${top1}/${answerableQuestions.length} (${Math.round((top1 / answerableQuestions.length) * 100)}%)`,
      top3: `${top3}/${answerableQuestions.length} (${Math.round((top3 / answerableQuestions.length) * 100)}%)`,
      top5: `${top5}/${answerableQuestions.length} (${Math.round((top5 / answerableQuestions.length) * 100)}%)`,
      missesTop5,
    };
  } catch (err) {
    return { status: 'untested', reason: err.message };
  } finally {
    if (!keepTempEs) {
      await client.indices.delete({ index: TEMP_ES_INDEX }).catch(() => {});
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!process.env.MONGO_URL) {
    console.error('MONGO_URL missing in backend/.env.');
    process.exit(1);
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.error('GEMINI_API_KEY missing in backend/.env.');
    process.exit(1);
  }

  console.log(`Connecting to Atlas dev database "${DEV_DB_NAME}" (leaving production "notes_db" untouched)...`);
  await mongoose.connect(process.env.MONGO_URL, { dbName: DEV_DB_NAME });

  // Hard safety guard: never write to production notes_db
  if (mongoose.connection.name !== DEV_DB_NAME || mongoose.connection.name === 'notes_db') {
    throw new Error(`Safety abort: connected to "${mongoose.connection.name}", expected "${DEV_DB_NAME}".`);
  }

  const testSet = JSON.parse(fs.readFileSync(args.testFile, 'utf8'));
  const userANotesInput = [...testSet.notes, ...DUMMY_NOTES, ...OVERLAPPING_NOTES];
  const answerable = testSet.questions.filter((q) => q.expected !== null);
  const unanswerable = [
    ...testSet.questions.filter((q) => q.expected === null),
    ...EXTRA_UNANSWERABLE_QUESTIONS,
  ];
  const allQuestions = [...answerable, ...unanswerable];

  // Ensure dedicated eval users A and B
  const ensureUser = async (email, displayName) => {
    let u = await User.findOne({ primaryEmail: email });
    if (!u) {
      u = await User.create({
        displayName,
        primaryEmail: email,
        email: [email],
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
      });
    }
    return u;
  };

  const userA = await ensureUser(USER_A_EMAIL, 'RAG Eval User A');
  const userB = await ensureUser(USER_B_EMAIL, 'RAG Eval User B');

  await NoteChunk.deleteMany({ user: { $in: [userA._id, userB._id] } });
  await Note.deleteMany({ user: { $in: [userA._id, userB._id] } });

  const insertedA = await Note.insertMany(
    userANotesInput.map((n) => ({
      title: n.title,
      content: n.content,
      tags: n.tags || [],
      user: userA._id,
      isPinned: false,
      isArchived: false,
      isDeleted: false,
    }))
  );
  const insertedB = await Note.insertMany(
    USER_B_NOTES.map((n) => ({
      title: n.title,
      content: n.content,
      tags: n.tags || [],
      user: userB._id,
      isPinned: false,
      isArchived: false,
      isDeleted: false,
    }))
  );

  const buildChunkDocs = (notes, ownerId) => {
    const out = [];
    for (const note of notes) {
      const hash = computeNoteContentHash(note, EMBEDDING_MODEL);
      for (const ch of chunkNote(note)) {
        out.push({
          user: ownerId,
          noteId: note._id,
          title: note.title,
          chunkIndex: ch.chunkIndex,
          text: ch.text,
          contentHash: hash,
          model: EMBEDDING_MODEL,
        });
      }
    }
    return out;
  };

  const chunksA = buildChunkDocs(insertedA, userA._id);
  const chunksB = buildChunkDocs(insertedB, userB._id);

  console.log(`Embedding ${chunksA.length} chunks for User A with ${EMBEDDING_MODEL}...`);
  const vecsA = await embed(chunksA.map((c) => c.text), 'document', {
    maxRetries: 4,
    baseDelayMs: 20000,
    timeoutMs: 30000,
    waitForBudget: true,
  });
  await NoteChunk.insertMany(chunksA.map((c, i) => ({
    user: c.user, noteId: c.noteId, chunkIndex: c.chunkIndex, text: c.text,
    embedding: vecsA[i], contentHash: c.contentHash, model: c.model,
  })));

  console.log(`Embedding ${chunksB.length} chunks for User B with ${EMBEDDING_MODEL}...`);
  const vecsB = await embed(chunksB.map((c) => c.text), 'document', {
    maxRetries: 4,
    baseDelayMs: 20000,
    timeoutMs: 30000,
    waitForBudget: true,
  });
  await NoteChunk.insertMany(chunksB.map((c, i) => ({
    user: c.user, noteId: c.noteId, chunkIndex: c.chunkIndex, text: c.text,
    embedding: vecsB[i], contentHash: c.contentHash, model: c.model,
  })));

  // Create or update Atlas Vector Search index on dev DB & wait until READY
  await ensureAtlasVectorIndex();

  const isolationQueries = [
    'ZEPHYR-9942-COBALT submarine blueprint budget review',
    'User B tax deductions investment dividends PAN reference',
    'How many labels can I put on one note?',
  ];
  const combinedQueries = [...allQuestions.map((q) => q.question), ...isolationQueries];

  console.log(`Embedding ${combinedQueries.length} queries with ${EMBEDDING_MODEL} (auto-throttled)...`);
  const allQueryVecs = await embed(combinedQueries, 'search', {
    maxRetries: 4,
    baseDelayMs: 20000,
    timeoutMs: 30000,
    waitForBudget: true,
  });

  // Give Atlas a brief moment to reflect newly inserted docs in vector index
  await sleep(5000);

  const titleByIdA = new Map(insertedA.map((n) => [String(n._id), n.title]));
  const titleByIdB = new Map(insertedB.map((n) => [String(n._id), n.title]));

  // Evaluate real $vectorSearch + keyword search
  const smartStats = { top1: 0, top3: 0, top5: 0, missesTop1: [], missesTop5: [] };
  const kwExact = { top1: 0, top3: 0, top5: 0, missesTop5: [] };
  const kwToken = { top1: 0, top3: 0, top5: 0, missesTop5: [] };
  const answerableScores = [];
  const unanswerableScores = [];

  for (let i = 0; i < allQuestions.length; i += 1) {
    const q = allQuestions[i];
    const qVec = allQueryVecs[i];
    const { rawHits, topNotes } = await runRealVectorSearch(userA._id, qVec, { limit: 5 });

    // Confirm zero User B leakage on every single query
    if (rawHits.some((h) => String(h.user) !== String(userA._id))) {
      throw new Error(`ISOLATION FAILURE: User A query "${q.question}" returned another user's chunk!`);
    }

    const titles = topNotes.map((h) => titleByIdA.get(String(h.noteId)) || 'Unknown');
    const topScore = topNotes[0] ? Number(topNotes[0].score.toFixed(4)) : 0;
    const topTitle = titles[0] || '(none)';

    if (q.expected !== null) {
      const rank = titles.indexOf(q.expected);
      if (rank === 0) smartStats.top1 += 1;
      else smartStats.missesTop1.push({ question: q.question, expected: q.expected, rank: rank === -1 ? null : rank + 1, got: titles, topScore });
      if (rank >= 0 && rank < 3) smartStats.top3 += 1;
      if (rank >= 0 && rank < 5) smartStats.top5 += 1;
      else smartStats.missesTop5.push({ question: q.question, expected: q.expected, got: titles, topScore });

      answerableScores.push({ question: q.question, expected: q.expected, rank: rank === -1 ? null : rank + 1, topTitle, atlasScore: topScore });

      const exactTitles = await runMongoExactKeyword(userA._id, q.question);
      const rExact = exactTitles.indexOf(q.expected);
      if (rExact === 0) kwExact.top1 += 1;
      if (rExact >= 0 && rExact < 3) kwExact.top3 += 1;
      if (rExact >= 0 && rExact < 5) kwExact.top5 += 1;
      else kwExact.missesTop5.push({ question: q.question, expected: q.expected, got: exactTitles });

      const tokenTitles = await runMongoTokenKeyword(userA._id, q.question);
      const rToken = tokenTitles.indexOf(q.expected);
      if (rToken === 0) kwToken.top1 += 1;
      if (rToken >= 0 && rToken < 3) kwToken.top3 += 1;
      if (rToken >= 0 && rToken < 5) kwToken.top5 += 1;
      else kwToken.missesTop5.push({ question: q.question, expected: q.expected, got: tokenTitles });
    } else {
      unanswerableScores.push({ question: q.question, topTitle, atlasScore: topScore });
    }
  }

  // Two-user isolation checks through real Atlas $vectorSearch
  const isoStart = allQuestions.length;
  const userAForBSecret1 = await runRealVectorSearch(userA._id, allQueryVecs[isoStart], { limit: 5 });
  const userAForBSecret2 = await runRealVectorSearch(userA._id, allQueryVecs[isoStart + 1], { limit: 5 });
  const userBForBControl = await runRealVectorSearch(userB._id, allQueryVecs[isoStart], { limit: 5 });
  const userBForAQuestion = await runRealVectorSearch(userB._id, allQueryVecs[isoStart + 2], { limit: 5 });

  const isolationReport = {
    userAQueryForBSecret1_leakedCount: userAForBSecret1.rawHits.filter((h) => String(h.user) === String(userB._id)).length,
    userAQueryForBSecret2_leakedCount: userAForBSecret2.rawHits.filter((h) => String(h.user) === String(userB._id)).length,
    userBQueryForAQuestion_leakedCount: userBForAQuestion.rawHits.filter((h) => String(h.user) === String(userA._id)).length,
    userBControlFoundOwnNote: userBForBControl.topNotes.some((h) => titleByIdB.get(String(h.noteId)) === 'Cobalt Submarine Blueprint Secret'),
    passed:
      userAForBSecret1.rawHits.every((h) => String(h.user) === String(userA._id)) &&
      userAForBSecret2.rawHits.every((h) => String(h.user) === String(userA._id)) &&
      userBForAQuestion.rawHits.every((h) => String(h.user) === String(userB._id)) &&
      userBForBControl.topNotes.some((h) => titleByIdB.get(String(h.noteId)) === 'Cobalt Submarine Blueprint Secret'),
  };

  // Optional temp Elasticsearch comparison (never touches production index)
  console.log('Running Elasticsearch comparison on temporary index...');
  const esReport = await runTempElasticsearchEval(userA._id, insertedA, answerable, args.keepTempEs);

  // Threshold evaluation + sweep across cosine similarity range for threshold recommendation
  const threshold = args.minScore;
  const answerablePassing = answerableScores.filter((x) => x.atlasScore >= threshold).length;
  const answerableBlocked = answerableScores.filter((x) => x.atlasScore < threshold);
  const unanswerableBlocked = unanswerableScores.filter((x) => x.atlasScore < threshold).length;
  const unanswerablePassedThrough = unanswerableScores.filter((x) => x.atlasScore >= threshold);
  const thresholdSweep = [];
  for (let t = 0.55; t <= 0.9001; t += 0.02) {
    const val = Number(t.toFixed(2));
    const aPass = answerableScores.filter((x) => x.atlasScore >= val).length;
    const uBlock = unanswerableScores.filter((x) => x.atlasScore < val).length;
    thresholdSweep.push({
      threshold: val,
      answerableRecall: `${aPass}/${answerable.length}`,
      unanswerableRejected: `${uBlock}/${unanswerable.length}`,
    });
  }

  const report = {
    database: mongoose.connection.name,
    vectorIndex: VECTOR_INDEX_NAME,
    model: EMBEDDING_MODEL,
    noteCounts: {
      userA_total: insertedA.length,
      testNotes: testSet.notes.length,
      dummyNotes: DUMMY_NOTES.length,
      overlappingNotes: OVERLAPPING_NOTES.length,
      userB_total: insertedB.length,
      totalChunksIndexed: chunksA.length + chunksB.length,
    },
    accuracy: {
      smartVectorSearch: {
        top1: `${smartStats.top1}/${answerable.length} (${Math.round((smartStats.top1 / answerable.length) * 100)}%)`,
        top3: `${smartStats.top3}/${answerable.length} (${Math.round((smartStats.top3 / answerable.length) * 100)}%)`,
        top5: `${smartStats.top5}/${answerable.length} (${Math.round((smartStats.top5 / answerable.length) * 100)}%)`,
      },
      elasticsearch: esReport,
      keywordExactAppQuery: {
        top1: `${kwExact.top1}/${answerable.length} (${Math.round((kwExact.top1 / answerable.length) * 100)}%)`,
        top3: `${kwExact.top3}/${answerable.length} (${Math.round((kwExact.top3 / answerable.length) * 100)}%)`,
        top5: `${kwExact.top5}/${answerable.length} (${Math.round((kwExact.top5 / answerable.length) * 100)}%)`,
      },
      keywordTokenized: {
        top1: `${kwToken.top1}/${answerable.length} (${Math.round((kwToken.top1 / answerable.length) * 100)}%)`,
        top3: `${kwToken.top3}/${answerable.length} (${Math.round((kwToken.top3 / answerable.length) * 100)}%)`,
        top5: `${kwToken.top5}/${answerable.length} (${Math.round((kwToken.top5 / answerable.length) * 100)}%)`,
      },
    },
    isolation: isolationReport,
    thresholdCheck: {
      threshold,
      minAnswerableScore: Math.min(...answerableScores.map((x) => x.atlasScore)),
      maxAnswerableScore: Math.max(...answerableScores.map((x) => x.atlasScore)),
      minUnanswerableScore: Math.min(...unanswerableScores.map((x) => x.atlasScore)),
      maxUnanswerableScore: Math.max(...unanswerableScores.map((x) => x.atlasScore)),
      answerableRecallAtThreshold: `${answerablePassing}/${answerable.length}`,
      answerableBlocked,
      unanswerableRejectedAtThreshold: `${unanswerableBlocked}/${unanswerable.length}`,
      unanswerablePassedThrough,
      thresholdSweep,
    },
    smartMissesTop1: smartStats.missesTop1,
    smartMissesTop5: smartStats.missesTop5,
    answerableScores,
    unanswerableScores,
  };

  if (args.saveReport) {
    fs.writeFileSync(args.saveReport, JSON.stringify(report, null, 2), 'utf8');
  }

  console.log('\n=== PHASE 2 ATLAS $vectorSearch REPORT ===');
  console.log(JSON.stringify(report, null, 2));

  await mongoose.disconnect();
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch(async (err) => {
    console.error('Atlas evaluation failed:', err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
