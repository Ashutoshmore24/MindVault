import express from 'express';
import { getAllNotes, searchNotes, reindexUserNotes, getNoteById, createNote, updateNote, deleteNote} from '../controllers/notes.controller.js';
import { uploadMultipleImages } from '../middleware/upload.js';

const router = express.Router();

// Auth Middleware: Rejects any request if the user is not logged in via Google
router.use((req, res, next) => {
    if (!req.isAuthenticated()) {
        return res.status(401).json({ message: "Access Denied: Please log in to view your MindVault." });
    }

    return next();
    
});

router.get('/', getAllNotes); 
router.get('/search', searchNotes);
router.post('/reindex', reindexUserNotes);
router.get('/:id', getNoteById)
router.post('/', uploadMultipleImages('images', 5), createNote);
router.put('/:id', uploadMultipleImages('images', 5), updateNote);
router.delete('/:id', deleteNote);

export default router;