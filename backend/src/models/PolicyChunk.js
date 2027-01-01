import mongoose from 'mongoose';
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '../utils/embed.js';

const policyChunkSchema = new mongoose.Schema(
  {
    sectionId: {
      type: String,
      required: true,
      index: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    title: {
      type: String,
      required: true,
    },
    url: {
      type: String,
      required: true,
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

policyChunkSchema.index({ sectionId: 1, chunkIndex: 1 }, { unique: true });

const PolicyChunk = mongoose.model('PolicyChunk', policyChunkSchema);

export default PolicyChunk;
