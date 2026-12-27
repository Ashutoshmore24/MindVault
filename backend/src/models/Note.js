import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    content: {
        type: String,
        required: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    attachments: [{
        url: {
            type: String,
            required: true
        },
        publicId: {
            type: String,
            required: true
        }
    }],
    isPinned: {
        type: Boolean,
        default: false
    },
    isArchived: {
        type: Boolean,
        default: false
    },
    archivedAt: {
        type: Date,
        default: null
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    deletedAt: {
        type: Date,
        default: null
    },
    summary: {
        type: String,
        default: ""
    },
    summaryUpdatedAt: {
        type: Date,
        default: null
    },
    tags: {
        type: [String],
        default: []
    }
},
    { timestamps: true }
);

noteSchema.index({ user: 1, isDeleted: 1, isArchived: 1, isPinned: -1, createdAt: -1 });
noteSchema.index({ user: 1, isDeleted: 1, isArchived: 1, tags: 1 });

const Note = mongoose.model("Note", noteSchema);

export default Note;
