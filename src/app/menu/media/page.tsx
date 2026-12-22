"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ArrowLeft, Upload, FileText, Image as ImageIcon, Film, Music, File as FileIcon,
  Trash2, Edit2, Check, X, Loader2, Search, FolderOpen,
  ChevronLeft, ChevronRight, Download, Eye
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type MediaCategory = "image" | "pdf" | "video" | "audio" | "other";

interface MediaItem {
  id: string;
  file_name: string;
  file_url: string;
  file_path: string;
  file_type: MediaCategory;
  mime_type: string | null;
  caption: string | null;
  created_at: string;
}

const detectFileType = (file: File): MediaCategory => {
  const mime = file.type.toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  if (mime.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif", "heic", "svg"].includes(ext)) {
    return "image";
  }
  if (mime === "application/pdf" || ext === "pdf") {
    return "pdf";
  }
  if (mime.startsWith("video/") || ["mp4", "mov", "webm", "mkv"].includes(ext)) {
    return "video";
  }
  if (mime.startsWith("audio/") || ["mp3", "wav", "m4a", "ogg"].includes(ext)) {
    return "audio";
  }
  return "other";
};

export default function MenuMediaPage() {
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | MediaCategory>("all");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState("");

  const [itemToDelete, setItemToDelete] = useState<MediaItem | null>(null);

  // Lightbox popup state (index in filteredItems)
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const fetchMedia = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("menu_media")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching media:", error);
    } else if (data) {
      setMediaItems(data as MediaItem[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchMedia();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    setIsUploading(true);
    try {
      const fileExt = selectedFile.name.split(".").pop()?.toLowerCase() || "bin";
      const uniqueName = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
      const filePath = `uploads/${uniqueName}`;

      const { error: uploadError } = await supabase.storage
        .from("menu_media")
        .upload(filePath, selectedFile);

      if (uploadError) {
        console.error("Storage upload error:", uploadError);
        alert(`Failed to upload file: ${uploadError.message}`);
        setIsUploading(false);
        return;
      }

      const { data: { publicUrl } } = supabase.storage
        .from("menu_media")
        .getPublicUrl(filePath);

      const { error: dbError } = await supabase.from("menu_media").insert({
        file_name: selectedFile.name,
        file_url: publicUrl,
        file_path: filePath,
        file_type: detectFileType(selectedFile),
        mime_type: selectedFile.type || null,
        caption: caption.trim() || null,
      });

      if (dbError) {
        console.error("DB insert error:", dbError);
        alert(`File uploaded, but failed to save details: ${dbError.message}`);
      } else {
        setSelectedFile(null);
        setCaption("");
        if (fileInputRef.current) fileInputRef.current.value = "";
        await fetchMedia();
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveCaption = async (id: string) => {
    const { error } = await supabase
      .from("menu_media")
      .update({ caption: editCaption.trim() || null })
      .eq("id", id);

    if (error) {
      console.error("Error updating caption:", error);
      alert("Failed to update caption.");
    } else {
      setEditingId(null);
      await fetchMedia();
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;

    if (itemToDelete.file_path) {
      await supabase.storage.from("menu_media").remove([itemToDelete.file_path]);
    }

    const { error } = await supabase
      .from("menu_media")
      .delete()
      .eq("id", itemToDelete.id);

    if (error) {
      console.error("Delete error:", error);
      alert("Failed to delete media item.");
    } else {
      setItemToDelete(null);
      setPreviewIndex(null);
      await fetchMedia();
    }
  };

  const filteredItems = useMemo(() => {
    return mediaItems.filter((item) => {
      if (typeFilter !== "all" && item.file_type !== typeFilter) return false;
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        const matchesName = item.file_name.toLowerCase().includes(q);
        const matchesCaption = (item.caption || "").toLowerCase().includes(q);
        return matchesName || matchesCaption;
      }
      return true;
    });
  }, [mediaItems, typeFilter, searchQuery]);

  const activePreviewItem =
    previewIndex !== null && filteredItems[previewIndex]
      ? filteredItems[previewIndex]
      : null;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewIndex === null || filteredItems.length <= 1) return;
    setPreviewIndex((previewIndex - 1 + filteredItems.length) % filteredItems.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewIndex === null || filteredItems.length <= 1) return;
    setPreviewIndex((previewIndex + 1) % filteredItems.length);
  };

  useEffect(() => {
    if (previewIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && filteredItems.length > 1) {
        setPreviewIndex((prev) =>
          prev === null ? null : (prev - 1 + filteredItems.length) % filteredItems.length
        );
      } else if (e.key === "ArrowRight" && filteredItems.length > 1) {
        setPreviewIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredItems.length
        );
      } else if (e.key === "Escape") {
        setPreviewIndex(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewIndex, filteredItems.length]);

  const renderCardThumbnail = (item: MediaItem, index: number) => {
    if (item.file_type === "image") {
      return (
        <button
          type="button"
          onClick={() => setPreviewIndex(index)}
          className="block w-full h-48 bg-slate-100 overflow-hidden cursor-pointer focus:outline-none"
        >
          <img
            src={item.file_url}
            alt={item.caption || item.file_name}
            className="w-full h-full object-cover hover:scale-105 transition-transform duration-200"
          />
        </button>
      );
    }

    if (item.file_type === "video") {
      return (
        <button
          type="button"
          onClick={() => setPreviewIndex(index)}
          className="relative w-full h-48 bg-black flex items-center justify-center cursor-pointer group focus:outline-none overflow-hidden"
        >
          <video
            src={item.file_url}
            muted
            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none"
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="bg-black/60 text-white p-3 rounded-full group-hover:scale-110 transition-transform">
              <Film className="w-6 h-6" />
            </div>
          </div>
        </button>
      );
    }

    if (item.file_type === "audio") {
      return (
        <button
          type="button"
          onClick={() => setPreviewIndex(index)}
          className="w-full h-48 bg-emerald-50/50 hover:bg-emerald-50 transition-colors flex flex-col items-center justify-center p-4 gap-2 cursor-pointer focus:outline-none"
        >
          <Music className="w-12 h-12 text-emerald-600" />
          <span className="text-xs font-medium text-emerald-700 uppercase tracking-wider">
            Play Audio
          </span>
        </button>
      );
    }

    const Icon = item.file_type === "pdf" ? FileText : FileIcon;
    return (
      <button
        type="button"
        onClick={() => setPreviewIndex(index)}
        className="w-full h-48 bg-slate-50 hover:bg-emerald-50/40 transition-colors flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer focus:outline-none"
      >
        <Icon className="w-12 h-12 text-emerald-600" />
        <span className="text-xs font-medium text-emerald-700 uppercase tracking-wider">
          {item.file_type === "pdf" ? "View PDF" : "View File"}
        </span>
      </button>
    );
  };

  const renderLightboxContent = (item: MediaItem) => {
    if (item.file_type === "image") {
      return (
        <img
          key={item.id}
          src={item.file_url}
          alt={item.caption || item.file_name}
          className="max-h-[75vh] max-w-full object-contain rounded-lg shadow-2xl select-none"
        />
      );
    }

    if (item.file_type === "video") {
      return (
        <video
          key={item.id}
          src={item.file_url}
          controls
          autoPlay
          className="max-h-[75vh] max-w-full rounded-lg bg-black shadow-2xl"
        />
      );
    }

    if (item.file_type === "pdf") {
      return (
        <iframe
          key={item.id}
          src={item.file_url}
          title={item.file_name}
          className="w-full h-[75vh] bg-white rounded-lg shadow-2xl border-0"
        />
      );
    }

    if (item.file_type === "audio") {
      return (
        <div
          key={item.id}
          className="bg-white rounded-xl p-8 w-full max-w-md flex flex-col items-center gap-4 shadow-2xl"
        >
          <div className="p-4 rounded-full bg-emerald-100 text-emerald-700">
            <Music className="w-12 h-12" />
          </div>
          <p className="text-sm font-semibold text-slate-800 text-center break-all">
            {item.file_name}
          </p>
          <audio src={item.file_url} controls autoPlay className="w-full" />
        </div>
      );
    }

    return (
      <div
        key={item.id}
        className="bg-white rounded-xl p-8 w-full max-w-md flex flex-col items-center gap-4 shadow-2xl text-center"
      >
        <div className="p-4 rounded-full bg-slate-100 text-emerald-700">
          <FileIcon className="w-12 h-12" />
        </div>
        <p className="text-sm font-semibold text-slate-800 break-all">{item.file_name}</p>
        <p className="text-xs text-slate-500">
          Preview is not available for this file type.
        </p>
        <a
          href={item.file_url}
          download={item.file_name}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium transition-colors"
        >
          <Download className="w-4 h-4" /> Download File
        </a>
      </div>
    );
  };

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Menu Mgmt.
          </Link>
          <h1 className="font-serif text-3xl font-bold text-emerald-900 flex items-center gap-3">
            <FolderOpen className="w-8 h-8 text-emerald-600" />
            Saved Media & Files
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Save menu PDFs, reference photos, videos, audio notes, or any other files with captions.
          </p>
        </div>
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">
          Upload New Media
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5">
            <label className="flex items-center justify-between gap-2 px-3 py-2.5 border border-dashed border-emerald-400 rounded-lg bg-emerald-50/30 hover:bg-emerald-50 cursor-pointer transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm text-slate-700 truncate">
                  {selectedFile ? selectedFile.name : "Choose PDF, image, video, or any file..."}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                disabled={isUploading}
              />
              {selectedFile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-slate-400 hover:text-red-500"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </label>
          </div>

          <div className="md:col-span-5">
            <input
              type="text"
              placeholder="Add a caption or note (optional)..."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              disabled={isUploading}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-2">
            <Button
              type="submit"
              disabled={!selectedFile || isUploading}
              className="w-full bg-emerald-700 hover:bg-emerald-800 text-white h-[42px] disabled:opacity-50"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Saving...
                </>
              ) : (
                "Save Media"
              )}
            </Button>
          </div>
        </div>
      </form>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by file name or caption..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "image", "pdf", "video", "audio", "other"] as const).map((type) => (
            <button
              key={type}
              onClick={() => {
                setTypeFilter(type);
                setPreviewIndex(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                typeFilter === type
                  ? "bg-emerald-700 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {type === "pdf" ? "PDFs" : type === "all" ? "All" : `${type}s`}
            </button>
          ))}
        </div>
      </div>

      {/* Media Grid */}
      {loading ? (
        <div className="py-16 text-center text-emerald-600 font-medium">Loading saved media...</div>
      ) : filteredItems.length === 0 ? (
        <div className="py-16 text-center bg-white border border-slate-200 rounded-xl text-slate-400 text-sm italic">
          {searchQuery || typeFilter !== "all"
            ? "No media matches your filter."
            : "No media saved yet. Upload a PDF, image, video, or any file above."}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item, index) => {
            const isEditing = editingId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col"
              >
                <div className="border-b border-slate-100">
                  {renderCardThumbnail(item, index)}
                </div>

                <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewIndex(index)}
                        className="text-sm font-semibold text-slate-800 hover:text-emerald-700 truncate flex items-center gap-1.5 text-left cursor-pointer"
                        title={item.file_name}
                      >
                        {item.file_type === "image" && <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                        {item.file_type === "pdf" && <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                        {item.file_type === "video" && <Film className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                        {item.file_type === "audio" && <Music className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                        {item.file_type === "other" && <FileIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                        <span className="truncate">{item.file_name}</span>
                      </button>
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          autoFocus
                          type="text"
                          value={editCaption}
                          onChange={(e) => setEditCaption(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveCaption(item.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          placeholder="Enter caption..."
                          className="flex-1 px-2 py-1 text-xs border border-emerald-400 rounded focus:outline-none"
                        />
                        <button
                          onClick={() => handleSaveCaption(item.id)}
                          className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                          title="Save"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600 whitespace-pre-wrap break-words">
                        {item.caption || <span className="italic text-slate-400">No caption</span>}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setPreviewIndex(index)}
                      className="text-xs font-medium text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingId(item.id);
                          setEditCaption(item.caption || "");
                        }}
                        className="p-1.5 text-slate-400 hover:text-emerald-600 rounded hover:bg-emerald-50 transition-colors"
                        title="Edit Caption"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setItemToDelete(item)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors"
                        title="Delete File"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Popup */}
      {activePreviewItem && previewIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col justify-between p-4 sm:p-6"
          onClick={() => setPreviewIndex(null)}
        >
          {/* Top Bar */}
          <div
            className="flex items-center justify-between text-white gap-4 max-w-6xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-medium bg-white/15 px-2.5 py-1 rounded-full shrink-0">
                {previewIndex + 1} / {filteredItems.length}
              </span>
              <span className="text-sm font-medium truncate">{activePreviewItem.file_name}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={activePreviewItem.file_url}
                download={activePreviewItem.file_name}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Download"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setPreviewIndex(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Media Area with Left/Right Arrows */}
          <div className="relative flex-1 flex items-center justify-center my-4 max-w-6xl w-full mx-auto min-h-0">
            {filteredItems.length > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                className="absolute left-0 sm:-left-2 z-10 p-2.5 sm:p-3 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 transition-colors cursor-pointer shadow-lg"
                title="Previous"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div
              className="w-full h-full flex items-center justify-center px-12 sm:px-16"
              onClick={(e) => e.stopPropagation()}
            >
              {renderLightboxContent(activePreviewItem)}
            </div>

            {filteredItems.length > 1 && (
              <button
                type="button"
                onClick={handleNext}
                className="absolute right-0 sm:-right-2 z-10 p-2.5 sm:p-3 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 transition-colors cursor-pointer shadow-lg"
                title="Next"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Bottom Caption */}
          <div
            className="max-w-3xl w-full mx-auto text-center min-h-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            {activePreviewItem.caption && (
              <p className="text-sm text-white/90 bg-white/10 px-4 py-2 rounded-lg inline-block">
                {activePreviewItem.caption}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      <Dialog open={!!itemToDelete} onOpenChange={(open) => !open && setItemToDelete(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-slate-600">
              Are you sure you want to delete <strong>{itemToDelete?.file_name}</strong>? This action cannot be undone.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setItemToDelete(null)}>Cancel</Button>
            <Button className="bg-red-500 hover:bg-red-600 text-white" onClick={confirmDelete}>
              Delete File
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}