"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ArrowLeft, Upload, FileText, Image as ImageIcon, Film, Music, File as FileIcon,
  Trash2, Edit2, Check, X, Loader2, Search, FolderOpen,
  ChevronLeft, ChevronRight, Download, Eye, Link as LinkIcon, ExternalLink
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type MediaCategory = "image" | "pdf" | "video" | "audio" | "link" | "other";

const TYPE_ORDER: MediaCategory[] = ["image", "pdf", "video", "audio", "link", "other"];

const TYPE_LABELS: Record<MediaCategory, string> = {
  image: "Images",
  pdf: "PDFs",
  video: "Videos",
  audio: "Audio",
  link: "Links",
  other: "Other",
};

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

  // File upload states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Link upload states
  const [linkUrl, setLinkUrl] = useState("");
  const [linkCaption, setLinkCaption] = useState("");
  const [isSavingLink, setIsSavingLink] = useState(false);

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

      const trimmedCaption = caption.trim();

      const { error: dbError } = await supabase.from("menu_media").insert({
        file_name: trimmedCaption || "",
        file_url: publicUrl,
        file_path: filePath,
        file_type: detectFileType(selectedFile),
        mime_type: selectedFile.type || null,
        caption: trimmedCaption || null,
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

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim()) return;

    setIsSavingLink(true);
    try {
      let formattedUrl = linkUrl.trim();
      if (!formattedUrl.startsWith("http://") && !formattedUrl.startsWith("https://")) {
        formattedUrl = `https://${formattedUrl}`;
      }

      const trimmedCaption = linkCaption.trim();

      const { error } = await supabase.from("menu_media").insert({
        file_name: trimmedCaption || "",
        file_url: formattedUrl,
        file_path: "",
        file_type: "link",
        mime_type: null,
        caption: trimmedCaption || null,
      });

      if (error) {
        console.error("DB insert error:", error);
        alert(`Failed to save link: ${error.message}`);
      } else {
        setLinkUrl("");
        setLinkCaption("");
        await fetchMedia();
      }
    } finally {
      setIsSavingLink(false);
    }
  };

  const handleSaveCaption = async (id: string) => {
    const trimmed = editCaption.trim();
    const { error } = await supabase
      .from("menu_media")
      .update({
        caption: trimmed || null,
        file_name: trimmed || "",
      })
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

  const handleDownload = async (item: MediaItem) => {
    try {
      const response = await fetch(item.file_url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const ext =
        item.file_path?.split(".").pop()?.toLowerCase() ||
        item.file_url.split(".").pop()?.split("?")[0]?.toLowerCase() ||
        "";

      const cleanBase = (item.caption?.trim() || "file").replace(/[\\/:*?"<>|]/g, "_");
      const fileName =
        ext && !cleanBase.toLowerCase().endsWith(`.${ext}`)
          ? `${cleanBase}.${ext}`
          : cleanBase;

      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Download failed:", err);
      window.open(item.file_url, "_blank", "noopener,noreferrer");
    }
  };

  const filteredItems = useMemo(() => {
    return mediaItems
      .filter((item) => {
        if (typeFilter !== "all" && item.file_type !== typeFilter) return false;
        if (searchQuery.trim() !== "") {
          const q = searchQuery.toLowerCase();
          const matchesCaption = (item.caption || "").toLowerCase().includes(q);
          const matchesUrl = item.file_type === "link" && item.file_url.toLowerCase().includes(q);
          return matchesCaption || matchesUrl;
        }
        return true;
      })
      .sort((a, b) => TYPE_ORDER.indexOf(a.file_type) - TYPE_ORDER.indexOf(b.file_type));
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
            alt={item.caption || "Saved image"}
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

    if (item.file_type === "link") {
      return (
        <a
          href={item.file_url}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full h-48 bg-emerald-50/40 hover:bg-emerald-50 transition-colors flex flex-col items-center justify-center gap-2 p-5 text-center"
        >
          <LinkIcon className="w-10 h-10 text-emerald-600" />
          <span className="text-xs font-medium text-emerald-700 uppercase tracking-wider flex items-center gap-1">
            Open Link <ExternalLink className="w-3 h-3" />
          </span>
          <span className="text-xs text-slate-500 break-all line-clamp-2 max-w-full">
            {item.file_url}
          </span>
        </a>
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
          alt={item.caption || "Saved image"}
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
          title={item.caption || "PDF Preview"}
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
          {item.caption && (
            <p className="text-sm font-semibold text-slate-800 text-center break-words">
              {item.caption}
            </p>
          )}
          <audio src={item.file_url} controls autoPlay className="w-full" />
        </div>
      );
    }

    if (item.file_type === "link") {
      return (
        <div
          key={item.id}
          className="bg-white rounded-xl p-8 w-full max-w-md flex flex-col items-center gap-4 shadow-2xl text-center"
        >
          <div className="p-4 rounded-full bg-emerald-100 text-emerald-700">
            <LinkIcon className="w-12 h-12" />
          </div>
          {item.caption && (
            <p className="text-base font-semibold text-slate-800 break-words">
              {item.caption}
            </p>
          )}
          <p className="text-xs text-slate-500 break-all">{item.file_url}</p>
          <a
            href={item.file_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium transition-colors"
          >
            <ExternalLink className="w-4 h-4" /> Open Link
          </a>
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
        {item.caption && (
          <p className="text-sm font-semibold text-slate-800 break-words">{item.caption}</p>
        )}
        <p className="text-xs text-slate-500">
          Preview is not available for this file type.
        </p>
        <button
          type="button"
          onClick={() => handleDownload(item)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" /> Download File
        </button>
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
            Saved Media
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Save menu PDFs, reference photos, videos, audio notes, links, or any other files.
          </p>
        </div>
      </div>

      {/* Upload Media & Add Link Box */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
        {/* Upload File Form */}
        <form onSubmit={handleUpload} className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">
            Upload Media / File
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
                placeholder="Caption (optional)..."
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

        {/* Divider */}
        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="mx-3 text-xs font-semibold text-slate-400 uppercase">OR Add Link</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        {/* Add Link Form */}
        <form onSubmit={handleAddLink} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5">
            <input
              type="text"
              placeholder="Paste link URL (e.g., https://...)"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              disabled={isSavingLink}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-5">
            <input
              type="text"
              placeholder="Caption (optional)..."
              value={linkCaption}
              onChange={(e) => setLinkCaption(e.target.value)}
              disabled={isSavingLink}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-2">
            <Button
              type="submit"
              variant="outline"
              disabled={!linkUrl.trim() || isSavingLink}
              className="w-full border-emerald-600 text-emerald-700 hover:bg-emerald-50 h-[42px] disabled:opacity-50"
            >
              {isSavingLink ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <LinkIcon className="w-4 h-4 mr-1.5" /> Save Link
                </>
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by caption or link..."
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
          {(["all", "image", "pdf", "video", "audio", "link", "other"] as const).map((type) => (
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
            : "No media saved yet. Upload a file or add a link above."}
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
                  <div>
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          autoFocus
                          type="text"
                          value={editCaption}
                          onChange={(e) => setEditCaption(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveCaption(item.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          placeholder="Enter caption (leave blank for none)..."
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
                    ) : item.caption ? (
                      <p className="text-sm font-medium text-slate-800 whitespace-pre-wrap break-words">
                        {item.caption}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    {item.file_type === "link" ? (
                      <a
                        href={item.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-emerald-700 hover:underline flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open Link
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewIndex(index)}
                        className="text-xs font-medium text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                    )}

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
                        title="Delete"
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
              {activePreviewItem.caption && (
                <span className="text-sm font-medium truncate">
                  {activePreviewItem.caption}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activePreviewItem.file_type === "link" ? (
                <a
                  href={activePreviewItem.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                  title="Open Link"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => handleDownload(activePreviewItem)}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  title="Download"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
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

          {/* Bottom Tag, Section & Caption */}
          <div
            className="max-w-3xl w-full mx-auto flex flex-col items-center gap-2 text-center min-h-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-semibold bg-emerald-600/80 text-white px-3 py-1 rounded-full">
                Saved Media
              </span>
              <span className="text-xs font-medium bg-white/15 text-white/90 px-3 py-1 rounded-full">
                {TYPE_LABELS[activePreviewItem.file_type]}
              </span>
            </div>

            {activePreviewItem.caption && (
              <p className="text-sm text-white/90 bg-white/10 px-4 py-2 rounded-lg inline-block break-words hyphens-auto">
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
              Are you sure you want to delete{" "}
              <strong>{itemToDelete?.caption || "this item"}</strong>? This action cannot be undone.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setItemToDelete(null)}>Cancel</Button>
            <Button className="bg-red-500 hover:bg-red-600 text-white" onClick={confirmDelete}>
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}