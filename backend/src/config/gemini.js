import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_INPUT_CHARS = 40000;

let cachedClient = null;

export const getGeminiModel = () => process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

export const isGeminiConfigured = () => Boolean(process.env.GEMINI_API_KEY?.trim());

const getGeminiClient = () => {
  if (!isGeminiConfigured()) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
    });
  }
  return cachedClient;
};

export const summarizeNoteContent = async ({ title, content }) => {
  const ai = getGeminiClient();
  if (!ai) {
    const error = new Error(
      'Gemini is not configured yet. Set GEMINI_API_KEY in your environment variables.'
    );
    error.statusCode = 503;
    throw error;
  }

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
