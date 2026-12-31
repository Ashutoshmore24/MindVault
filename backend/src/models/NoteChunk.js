import mongoose from 'mongoose';
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '../utils/embed.js';

const noteChunkSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    noteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Note',
      required: true,
      index: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === EMBEDDING_DIMENSIONS,
        message: `Embedding must contain exactly ${EMBEDDING_DIMENSIONS} dimensions.`,
      },
    },
    contentHash: {
      type: String,
      required: true,
    },
    model: {
      type: String,
      required: true,
      default: EMBEDDING_MODEL,
    },
  },
  { timestamps: true }
);

noteChunkSchema.index({ user: 1, noteId: 1, chunkIndex: 1 }, { unique: true });

const NoteChunk = mongoose.model('NoteChunk', noteChunkSchema);

export default NoteChunk;
