import express from 'express';
import {
  getAllNotes,
  getUserTags,
  getArchivedNotes,
  getTrashNotes,
  searchNotes,
  askNotes,
  reindexUserNotes,
  getNoteById,
  createNote,
  updateNote,
  toggleArchiveNote,
  togglePinNote,
  summarizeNote,
  fixGrammar,
  suggestTitle,
  transcribeVoiceNote,
  deleteNote,
  restoreNote,
  permanentDeleteNote,
  emptyTrash,
} from '../controllers/notes.controller.js';
import { uploadMultipleImages, uploadSingleAudio } from '../middleware/upload.js';

const router = express.Router();

// Auth Middleware: Rejects any request if the user is not logged in
router.use((req, res, next) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Access Denied: Please log in to view your MindVault." });
  }
  return next();
});

router.get('/', getAllNotes);
router.get('/tags', getUserTags);
router.get('/search', searchNotes);
router.post('/ask', askNotes);
router.get('/archived', getArchivedNotes);
router.get('/trash', getTrashNotes);
router.delete('/trash/empty', emptyTrash);
router.post('/reindex', reindexUserNotes);
router.post('/fix-grammar', fixGrammar);
router.post('/suggest-title', suggestTitle);
router.post('/transcribe', uploadSingleAudio('audio'), transcribeVoiceNote);

router.get('/:id', getNoteById);
router.post('/', uploadMultipleImages('images', 5), createNote);
router.put('/:id', uploadMultipleImages('images', 5), updateNote);
router.patch('/:id/archive', toggleArchiveNote);
router.patch('/:id/pin', togglePinNote);
router.post('/:id/restore', restoreNote);
router.post('/:id/summarize', summarizeNote);
router.delete('/:id/permanent', permanentDeleteNote);
router.delete('/:id', deleteNote);

export default router;
