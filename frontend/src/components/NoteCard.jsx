import React from "react";
import { ImageIcon, PenSquareIcon, Trash2Icon } from "lucide-react";
import toast from "react-hot-toast";
import { formatDate } from "../lib/utils";
import { Link } from "react-router-dom";
import api from "../lib/axios.js";

const NoteCard = ({ note, setNotes }) => {
  const handleDelete = async (e, id) => {
    e.preventDefault();
    e.stopPropagation(); // Prevents card link from firing

    if (!window.confirm("Are you sure you want to delete this note?")) return;

    try {
      await api.delete(`/api/notes/${id}`);
      setNotes((prev) => prev.filter((item) => item._id !== id));
      toast.success("Note deleted successfully");
    } catch (error) {
      console.log("Error in handleDelete", error);
      toast.error("Failed to delete note");
    }
  };

  return (
    <Link
      to={`/notes/${note._id}`}
      className="group card bg-base-100/60 backdrop-blur-md border border-base-content/10 
        shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 ease-out
        relative overflow-hidden before:absolute before:top-0 before:left-0 before:h-full 
        before:w-[4px] before:bg-[#ffea00] before:scale-y-70 hover:before:scale-y-100 
        before:transition-transform before:duration-300 before:origin-top"
    >
      {note.attachments?.length > 0 && (
        <div className="relative w-full overflow-hidden h-36 bg-base-200">
          <img
            src={note.attachments[0].url}
            alt={note.title}
            className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
          />
          {note.attachments.length > 1 && (
            <span className="absolute gap-1 badge badge-sm bg-black/70 text-white border-none bottom-2 right-2">
              <ImageIcon className="w-3 h-3" />
              {note.attachments.length}
            </span>
          )}
        </div>
      )}

      <div className="w-full h-full min-w-0 p-4 sm:p-6 card-body">
        {/* Title */}
        <h3 className="text-base font-semibold tracking-tight break-words sm:text-lg card-title text-base-content 
          group-hover:text-[#ffb300] transition-colors duration-200">
          {note.title}
        </h3>
        
        {/* Content */}
        <p className="mt-2 text-sm leading-relaxed break-words text-base-content/70 line-clamp-3">
          {note.content}
        </p>
        
        {/* Footer Actions */}
        <div className="items-center justify-between pt-4 mt-4 border-t border-base-content/5 card-actions">
          <span className="text-xs font-medium tracking-wide uppercase text-base-content/40">
            {formatDate(new Date(note.createdAt))}
          </span>
          
          <div className="flex items-center gap-1">
            {/* Edit Button Wrapper - FIXED: Changed Link to span to prevent nested link bugs */}
            <span
              className="transition-all rounded-md btn btn-ghost btn-xs text-base-content/60 hover:text-info hover:bg-info/10"
              title="Edit Note"
            >
              <PenSquareIcon className="size-4" />
            </span>
            
            {/* Delete Button */}
            <button
              className="transition-all rounded-md btn btn-ghost btn-xs text-base-content/60 hover:text-error hover:bg-error/10"
              onClick={(e) => handleDelete(e, note._id)}
              title="Delete Note"
            >
              <Trash2Icon className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default NoteCard;
