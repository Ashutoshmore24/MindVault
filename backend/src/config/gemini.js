import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_TRANSCRIBE_MODEL = 'gemini-transcribe-1';
const MAX_INPUT_CHARS = 40000;

let cachedClient = null;
let cachedBetaClient = null;

export const getGeminiModel = () => process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
export const getTranscribeModel = () =>
  process.env.GEMINI_TRANSCRIBE_MODEL?.trim() || DEFAULT_TRANSCRIBE_MODEL;

export const isGeminiConfigured = () => Boolean(process.env.GEMINI_API_KEY?.trim());

const assertGeminiConfigured = () => {
  if (!isGeminiConfigured()) {
    const error = new Error(
      'Gemini is not configured yet. Set GEMINI_API_KEY in your environment variables.'
    );
    error.statusCode = 503;
    throw error;
  }
};

const getGeminiClient = () => {
  assertGeminiConfigured();
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
    });
  }
  return cachedClient;
};

const getGeminiBetaClient = () => {
  assertGeminiConfigured();
  if (!cachedBetaClient) {
    cachedBetaClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      httpOptions: { apiVersion: 'v1beta' },
    });
  }
  return cachedBetaClient;
};

const normalizeAudioMimeType = (mimeType = '') => {
  const base = mimeType.split(';')[0].trim().toLowerCase();
  const map = {
    'audio/x-wav': 'audio/wav',
    'audio/x-m4a': 'audio/mp4',
    'audio/m4a': 'audio/mp4',
    'audio/mpeg': 'audio/mp3',
    'video/webm': 'audio/webm',
  };
  return map[base] || base || 'audio/webm';
};

export const summarizeNoteContent = async ({ title, content }) => {
  const ai = getGeminiClient();
  const trimmedContent = (content || '').trim().slice(0, MAX_INPUT_CHARS);
  const input = `Title: ${(title || 'Untitled').trim()}\n\nNote:\n${trimmedContent}`;

  const interaction = await ai.interactions.create({
    model: getGeminiModel(),
    input,
    system_instruction:
      'You summarize personal notes clearly and concisely. Return 2-4 crisp bullet points or a brief 2-sentence summary capturing the main points and any action items. Do not invent facts outside the note. Output plain text only.',
    store: false,
    generation_config: {
      thinking_level: 'minimal',
      max_output_tokens: 512,
    },
  });

  const summary = interaction.output_text?.trim();
  if (!summary) {
    throw new Error('Gemini returned an empty summary.');
  }

  return summary;
};

const stripJsonFence = (raw = '') =>
  raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

export const fixNoteGrammar = async ({ title = '', content = '' }) => {
  const ai = getGeminiClient();
  const safeTitle = (title || '').trim().slice(0, 300);
  const safeContent = (content || '').slice(0, MAX_INPUT_CHARS);

  const interaction = await ai.interactions.create({
    model: getGeminiModel(),
    input: JSON.stringify({ title: safeTitle, content: safeContent }),
    system_instruction:
      'You are a careful copy editor. The user gives you a JSON object with "title" and "content" for a note. Fix spelling, grammar, verb tense, subject-verb agreement, punctuation, and awkward phrasing in BOTH fields while preserving exact meaning, voice, language, and ALL Markdown formatting in "content" (headings, bold, italic, links, bullet/numbered lists, task checkboxes like "- [ ]", inline code, and fenced code blocks). Do NOT alter code inside code blocks or URLs. If a field is empty, keep it empty. Return ONLY a valid raw JSON object with keys "title" and "content" and nothing else (no markdown code fences or explanation).',
    store: false,
    generation_config: {
      thinking_level: 'minimal',
      max_output_tokens: 4096,
    },
  });

  const raw = stripJsonFence(interaction.output_text || '');
  if (!raw) {
    throw new Error('Gemini returned empty corrected text.');
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Gemini returned an unexpected format while fixing grammar.');
  }

  return {
    title: typeof parsed.title === 'string' ? parsed.title.trim() : safeTitle,
    content: typeof parsed.content === 'string' ? parsed.content : safeContent,
  };
};

export const suggestNoteTitle = async ({ content = '' }) => {
  const ai = getGeminiClient();
  const trimmedContent = (content || '').trim().slice(0, MAX_INPUT_CHARS);

  const interaction = await ai.interactions.create({
    model: getGeminiModel(),
    input: trimmedContent,
    system_instruction:
      'Generate a single clear, concise title (3 to 7 words) that accurately captures the main topic of the note. Output plain text ONLY — no quotes, no markdown, no bullet points, no trailing period, and no preamble.',
    store: false,
    generation_config: {
      thinking_level: 'minimal',
      max_output_tokens: 64,
    },
  });

  const title = (interaction.output_text || '')
    .trim()
    .replace(/^["'`#*\s]+|["'`.\s]+$/g, '')
    .split('\n')[0]
    .trim();

  if (!title) {
    throw new Error('Gemini could not suggest a title.');
  }

  return title;
};

export const transcribeAudioBuffer = async ({ buffer, mimeType }) => {
  const ai = getGeminiBetaClient();
  const normalizedMime = normalizeAudioMimeType(mimeType);

  const interaction = await ai.interactions.create({
    model: getTranscribeModel(),
    input: [
      {
        type: 'audio',
        data: buffer.toString('base64'),
        mime_type: normalizedMime,
      },
    ],
    store: false,
    generation_config: {
      transcription_config: {
        mode: 'smart',
      },
    },
  });

  const transcript = interaction.output_text?.trim();
  if (!transcript) {
    const error = new Error('No speech was detected in the recording. Please try again.');
    error.statusCode = 422;
    throw error;
  }

  return transcript;
};
