"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Trash2, Plus, ArrowLeft, Loader2, Maximize2, X, Pencil,
  Image as ImageIcon, Link as LinkIcon, ExternalLink, Check,
  ChevronLeft, ChevronRight, FileText
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogTitle, DialogHeader } from "@/components/ui/dialog";

type OutfitItem = {
  id: string;
  category: string;
  content: string; // Image URL, Link URL, or Note Body
  text?: string;   // Image Caption, Link Title, or Note Title
  item_type: "image" | "link" | "note";
};

export default function OutfitPage() {
  const { eventName } = useParams();
  const router = useRouter();
  const rawName = eventName ? decodeURIComponent(String(eventName)) : "event";

  const [outfitItems, setOutfitItems] = useState<OutfitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Toggles the Insert Menu
  const [showAddMenu, setShowAddMenu] = useState(false);

  // States for inputs
  const [newCaption, setNewCaption] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newLinkTitle, setNewLinkTitle] = useState("");
  const [addingLink, setAddingLink] = useState(false);

  // States for Text Note input
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const [customTabs, setCustomTabs] = useState<string[]>([]);

  // States for Tab Editing
  const [editingTabName, setEditingTabName] = useState<string | null>(null);
  const [editTabInput, setEditTabInput] = useState("");

  // States for unified Deletion Confirmation
  const [deleteTarget, setDeleteTarget] = useState<
    { type: "item"; id: string } | { type: "tab"; name: string } | null
  >(null);

  // Derive tabs from ALL items
  const dbTabs = Array.from(
    new Set(
      outfitItems
        .filter((item) => item.category.startsWith("outfit_"))
        .map((item) =>
          item.category
            .replace("outfit_link_", "")
            .replace("outfit_note_", "")
            .replace("outfit_", "")
        )
    )
  );
  const allTabs = Array.from(new Set([...dbTabs, ...customTabs]));
  const [activeTab, setActiveTab] = useState(allTabs[0] || "");

  // State for Full Screen Lightbox & Editing Images
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [editingItem, setEditingItem] = useState<OutfitItem | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editPreviewUrl, setEditPreviewUrl] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // State for Editing Text Notes
  const [editingNote, setEditingNote] = useState<OutfitItem | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState("");
  const [editNoteContent, setEditNoteContent] = useState("");
  const [savingNoteEdit, setSavingNoteEdit] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const fetchOutfits = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("event_items")
      .select("*")
      .eq("event_name", rawName)
      .or(
        `category.like.outfit_%,category.like.outfit_link_%,category.like.outfit_note_%`
      );

    if (!error && data) {
      const mappedData: OutfitItem[] = data.map((item: any) => {
        const content = item.content || "";
        const category = item.category || "";
        const isSupabaseImage =
          content.includes("supabase.co/storage") ||
          content.includes("supabase.in/storage");
        const isLegacyLink =
          category.startsWith("outfit_") &&
          !category.startsWith("outfit_note_") &&
          !isSupabaseImage &&
          content.startsWith("http");

        let item_type: "image" | "link" | "note" = "image";
        if (category.startsWith("outfit_note_")) {
          item_type = "note";
        } else if (category.startsWith("outfit_link_") || isLegacyLink) {
          item_type = "link";
        }

        return {
          id: item.id,
          category: item.category,
          content: item.content,
          text: item.text,
          item_type,
        };
      });
      setOutfitItems(mappedData);
    }
    setLoading(false);
  }, [rawName]);

  useEffect(() => {
    fetchOutfits();
  }, [fetchOutfits]);

  // Ensure activeTab stays valid if tabs change
  useEffect(() => {
    if (allTabs.length > 0 && !allTabs.includes(activeTab)) {
      setActiveTab(allTabs[0]);
    } else if (allTabs.length === 0) {
      setActiveTab("");
    }
  }, [allTabs, activeTab]);

  const activeItems = useMemo(() => {
    return activeTab
      ? outfitItems.filter(
          (item) =>
            item.category === `outfit_${activeTab}` ||
            item.category === `outfit_link_${activeTab}` ||
            item.category === `outfit_note_${activeTab}`
        )
      : [];
  }, [outfitItems, activeTab]);

  // All image items in the currently active tab (excluding links and notes)
  // All image items ordered visually by tab (tag)
  const allPhotos = useMemo(() => {
    return allTabs.flatMap((tab) =>
      outfitItems
        .filter(
          (item) =>
            item.category === `outfit_${tab}` &&
            item.item_type === "image" &&
            Boolean(item.content)
        )
        .map((item) => ({ ...item, tabName: tab }))
    );
  }, [allTabs, outfitItems]);

  const activePreviewItem =
    previewIndex !== null && allPhotos[previewIndex]
      ? allPhotos[previewIndex]
      : null;

  const handleImageClick = (item: OutfitItem) => {
    const idx = allPhotos.findIndex((p) => p.id === item.id);
    if (idx !== -1) setPreviewIndex(idx);
  };

  const handlePrevPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewIndex === null || allPhotos.length <= 1) return;
    setPreviewIndex((previewIndex - 1 + allPhotos.length) % allPhotos.length);
  };

  const handleNextPhoto = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewIndex === null || allPhotos.length <= 1) return;
    setPreviewIndex((previewIndex + 1) % allPhotos.length);
  };

  // Keyboard arrow navigation + Escape to close
  useEffect(() => {
    if (previewIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && allPhotos.length > 1) {
        setPreviewIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + allPhotos.length) % allPhotos.length
        );
      } else if (e.key === "ArrowRight" && allPhotos.length > 1) {
        setPreviewIndex((prev) =>
          prev === null ? null : (prev + 1) % allPhotos.length
        );
      } else if (e.key === "Escape") {
        setPreviewIndex(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewIndex, allPhotos.length]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeTab) return;

    setUploading(true);
    try {
      const { data, error: uploadError } = await supabase.storage
        .from("task-images")
        .upload(
          `outfits/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.]/g, "")}`,
          file
        );

      if (uploadError) {
        alert(`Storage Error: ${uploadError.message}`);
        setUploading(false);
        return;
      }

      if (data?.path) {
        const { data: urlData } = supabase.storage
          .from("task-images")
          .getPublicUrl(data.path);

        const { error: dbError } = await supabase.from("event_items").insert({
          event_name: rawName,
          category: `outfit_${activeTab}`,
          text: newCaption.trim() || "Outfit Image",
          content: urlData.publicUrl,
        });

        if (dbError) {
          alert(`Database Error: ${dbError.message}`);
        } else {
          setNewCaption("");
          setShowAddMenu(false);
          fetchOutfits();
        }
      }
    } catch (err) {
      alert("An unexpected error occurred during upload.");
      console.error(err);
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleAddLink = async () => {
    if (!newLinkUrl.trim() || !activeTab) return;
    setAddingLink(true);
    try {
      let formattedUrl = newLinkUrl.trim();
      if (
        !formattedUrl.startsWith("http://") &&
        !formattedUrl.startsWith("https://")
      ) {
        formattedUrl = `https://${formattedUrl}`;
      }

      const { error: dbError } = await supabase.from("event_items").insert({
        event_name: rawName,
        category: `outfit_link_${activeTab}`,
        text: newLinkTitle.trim() || formattedUrl,
        content: formattedUrl,
      });

      if (dbError) {
        alert(`Database Error: ${dbError.message}`);
      } else {
        setNewLinkUrl("");
        setNewLinkTitle("");
        setShowAddMenu(false);
        fetchOutfits();
      }
    } catch (err) {
      console.error(err);
      alert("An unexpected error occurred while saving the link.");
    }
    setAddingLink(false);
  };

  const handleAddNote = async () => {
    if (!newNoteContent.trim() || !activeTab) return;
    setAddingNote(true);
    try {
      const { error: dbError } = await supabase.from("event_items").insert({
        event_name: rawName,
        category: `outfit_note_${activeTab}`,
        text: newNoteTitle.trim() || "",
        content: newNoteContent.trim(),
      });

      if (dbError) {
        alert(`Database Error: ${dbError.message}`);
      } else {
        setNewNoteTitle("");
        setNewNoteContent("");
        setShowAddMenu(false);
        fetchOutfits();
      }
    } catch (err) {
      console.error(err);
      alert("An unexpected error occurred while saving the note.");
    }
    setAddingNote(false);
  };

  const handleDeleteItemClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setDeleteTarget({ type: "item", id });
  };

  const handleDeleteTabClick = (e: React.MouseEvent, tab: string) => {
    e.stopPropagation();
    setDeleteTarget({ type: "tab", name: tab });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    if (deleteTarget.type === "item") {
      await supabase.from("event_items").delete().eq("id", deleteTarget.id);
    } else if (deleteTarget.type === "tab") {
      const tabToDelete = deleteTarget.name;
      await supabase
        .from("event_items")
        .delete()
        .eq("event_name", rawName)
        .or(
          `category.eq.outfit_${tabToDelete},category.eq.outfit_link_${tabToDelete},category.eq.outfit_note_${tabToDelete}`
        );

      const updatedCustomTabs = customTabs.filter((tab) => tab !== tabToDelete);
      setCustomTabs(updatedCustomTabs);

      if (activeTab === tabToDelete) {
        const remainingTabs = allTabs.filter((tab) => tab !== tabToDelete);
        setActiveTab(remainingTabs.length > 0 ? remainingTabs[0] : "");
      }
    }

    setPreviewIndex(null);
    fetchOutfits();
    setDeleteTarget(null);
  };

  const openEditModal = (e: React.MouseEvent, item: OutfitItem) => {
    e.stopPropagation();
    if (item.item_type === "link") {
      const updatedTitle = prompt("Edit Link Title:", item.text);
      const updatedUrl = prompt("Edit URL:", item.content);
      if (updatedUrl !== null) {
        supabase
          .from("event_items")
          .update({
            text: updatedTitle?.trim() || updatedUrl,
            content: updatedUrl.trim(),
          })
          .eq("id", item.id)
          .then(() => fetchOutfits());
      }
      return;
    }

    if (item.item_type === "note") {
      setEditingNote(item);
      setEditNoteTitle(item.text || "");
      setEditNoteContent(item.content || "");
      return;
    }

    setEditingItem(item);
    setEditCaption(item.text === "Outfit Image" ? "" : item.text || "");
    setEditFile(null);
    setEditPreviewUrl(null);
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setSavingEdit(true);

    try {
      let finalImageUrl = editingItem.content;

      if (editFile) {
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("task-images")
          .upload(
            `outfits/${Date.now()}_${editFile.name.replace(/[^a-zA-Z0-9.]/g, "")}`,
            editFile
          );

        if (uploadError) {
          alert(`Image Upload Failed: ${uploadError.message}`);
          setSavingEdit(false);
          return;
        }

        if (uploadData?.path) {
          const { data: urlData } = supabase.storage
            .from("task-images")
            .getPublicUrl(uploadData.path);
          finalImageUrl = urlData.publicUrl;
        }
      }

      const { error: updateError } = await supabase
        .from("event_items")
        .update({
          text: editCaption.trim() || "Outfit Image",
          content: finalImageUrl,
        })
        .eq("id", editingItem.id);

      if (updateError) {
        alert(`Update Error: ${updateError.message}`);
      } else {
        setEditingItem(null);
        fetchOutfits();
      }
    } catch (err) {
      console.error(err);
      alert("Failed to save changes.");
    }
    setSavingEdit(false);
  };

  const handleSaveNoteEdit = async () => {
    if (!editingNote || !editNoteContent.trim()) return;
    setSavingNoteEdit(true);

    try {
      const { error: updateError } = await supabase
        .from("event_items")
        .update({
          text: editNoteTitle.trim(),
          content: editNoteContent.trim(),
        })
        .eq("id", editingNote.id);

      if (updateError) {
        alert(`Update Error: ${updateError.message}`);
      } else {
        setEditingNote(null);
        fetchOutfits();
      }
    } catch (err) {
      console.error(err);
      alert("Failed to save note changes.");
    }
    setSavingNoteEdit(false);
  };

  const addNewTab = () => {
    const name = prompt("Enter new outfit category (e.g., Sangeet, Reception):");
    if (name && name.trim()) {
      const formattedName = name.trim();
      setCustomTabs((prev) => [...prev, formattedName]);
      setActiveTab(formattedName);
      setPreviewIndex(null);
    }
  };

  const startEditingTab = (e: React.MouseEvent, tab: string) => {
    e.stopPropagation();
    setEditingTabName(tab);
    setEditTabInput(tab);
  };

  const saveRenamedTab = async (oldName: string) => {
    const newName = editTabInput.trim();
    if (!newName || newName === oldName) {
      setEditingTabName(null);
      return;
    }

    await supabase
      .from("event_items")
      .update({ category: `outfit_${newName}` })
      .eq("event_name", rawName)
      .eq("category", `outfit_${oldName}`);

    await supabase
      .from("event_items")
      .update({ category: `outfit_link_${newName}` })
      .eq("event_name", rawName)
      .eq("category", `outfit_link_${oldName}`);

    await supabase
      .from("event_items")
      .update({ category: `outfit_note_${newName}` })
      .eq("event_name", rawName)
      .eq("category", `outfit_note_${oldName}`);

    setCustomTabs((prev) =>
      prev.map((tab) => (tab === oldName ? newName : tab))
    );
    if (activeTab === oldName) {
      setActiveTab(newName);
    }
    setEditingTabName(null);
    fetchOutfits();
  };

  const renderTextWithLinks = (text: string) => {
    return text.split(/(https?:\/\/[^\s]+)/g).map((part, index) =>
      /^https?:\/\/[^\s]+$/.test(part) ? (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-emerald-600 underline hover:text-emerald-700"
        >
          {part}
        </a>
      ) : (
        part
      )
    );
  };

  if (loading)
    return (
      <div className="p-12 text-center text-emerald-600">
        Loading Outfits &amp; Notes...
      </div>
    );

  return (
    <div className="p-6 md:p-12 max-w-5xl mx-auto">
      <Button
        variant="ghost"
        onClick={() => router.back()}
        className="mb-4 -ml-4 text-slate-500 hover:text-emerald-700"
      >
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to{" "}
        {rawName.charAt(0).toUpperCase() + rawName.slice(1)} Workspace
      </Button>

      <h1 className="text-3xl font-bold mb-6 text-emerald-900 capitalize">
        {rawName} Outfits
      </h1>

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          setActiveTab(val);
          setPreviewIndex(null);
        }}
      >
        <TabsList className="mb-6 flex flex-wrap h-auto bg-slate-100 p-1 rounded-lg gap-1">
          {allTabs.map((tab) => {
            const isEditing = editingTabName === tab;
            return (
              <div key={tab} className="relative group flex items-center">
                {isEditing ? (
                  <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-md shadow-sm border border-slate-200 z-10">
                    <input
                      type="text"
                      value={editTabInput}
                      onChange={(e) => setEditTabInput(e.target.value)}
                      onKeyDown={(e) =>
                        e.key === "Enter" && saveRenamedTab(tab)
                      }
                      className="w-24 text-sm font-medium outline-none bg-transparent text-slate-700"
                      autoFocus
                    />
                    <button
                      onClick={() => saveRenamedTab(tab)}
                      className="p-1 text-emerald-600 hover:text-emerald-700 rounded-md"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setEditingTabName(null)}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <TabsTrigger
                      value={tab}
                      className="rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm pr-12"
                    >
                      {tab}
                    </TabsTrigger>
                    <div className="absolute right-1 flex items-center opacity-50 md:opacity-0 group-hover:opacity-100 transition-opacity gap-0.5">
                      <button
                        onClick={(e) => startEditingTab(e, tab)}
                        className="p-1 rounded-full text-slate-400 hover:text-emerald-600 hover:bg-slate-200/60 transition-colors"
                        title={`Rename ${tab} category`}
                      >
                        <Pencil color="black" className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteTabClick(e, tab)}
                        className="p-1 rounded-full text-slate-400 hover:text-red-500 hover:bg-slate-200/60 transition-colors"
                        title={`Delete ${tab} category`}
                      >
                        <Trash2 color="red" className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}

          <Button
            variant="ghost"
            size="sm"
            onClick={addNewTab}
            className="ml-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
          >
            <Plus className="w-4 h-4 mr-1" /> Add Category
          </Button>
        </TabsList>

        <TabsContent value={activeTab} className="mt-0 space-y-4">
          {activeTab ? (
            <>
              {/* Toggled Upload UI */}
              {!showAddMenu ? (
                <div className="flex justify-start mb-4">
                  <Button
                    onClick={() => setShowAddMenu(true)}
                    variant="outline"
                    className="border-dashed border-emerald-300 text-emerald-700 hover:bg-emerald-50 bg-white"
                  >
                    <Plus className="w-4 h-4 mr-2" /> Insert Option
                  </Button>
                </div>
              ) : (
                <div className="mb-6 p-4 pt-5 bg-slate-50 border border-slate-200 rounded-2xl relative shadow-sm space-y-4">
                  <button
                    onClick={() => setShowAddMenu(false)}
                    className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition-colors"
                    title="Close Options"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider pl-1">
                    Insert New Option to {activeTab}
                  </h4>

                  <div className="flex flex-col xl:flex-row gap-4 xl:items-center">
                    {/* Add Image */}
                    <div className="flex flex-col sm:flex-row w-full xl:w-1/2 gap-2 items-stretch sm:items-center">
                      <input
                        type="text"
                        placeholder="Image Caption..."
                        value={newCaption}
                        onChange={(e) => setNewCaption(e.target.value)}
                        className="flex-1 border p-2 rounded-lg outline-none text-sm focus:border-emerald-500 bg-white"
                      />
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleUpload}
                        className="hidden"
                        accept="image/*"
                      />
                      <Button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="bg-emerald-600 hover:bg-emerald-700 whitespace-nowrap"
                      >
                        {uploading ? (
                          <Loader2 className="animate-spin w-4 h-4 mr-2" />
                        ) : (
                          <ImageIcon className="w-4 h-4 mr-2" />
                        )}{" "}
                        Upload Image
                      </Button>
                    </div>

                    {/* Vertical Divider (desktop) */}
                    <div className="hidden xl:block w-px h-10 bg-slate-200" />

                    {/* Add Link */}
                    <div className="flex flex-col sm:flex-row w-full xl:w-1/2 gap-2 items-stretch sm:items-center">
                      <input
                        type="text"
                        placeholder="Link Title..."
                        value={newLinkTitle}
                        onChange={(e) => setNewLinkTitle(e.target.value)}
                        className="w-full sm:w-1/3 border p-2 rounded-lg outline-none text-sm focus:border-emerald-500 bg-white"
                      />
                      <input
                        type="url"
                        placeholder="https://..."
                        value={newLinkUrl}
                        onChange={(e) => setNewLinkUrl(e.target.value)}
                        className="flex-1 border p-2 rounded-lg outline-none text-sm focus:border-emerald-500 bg-white"
                      />
                      <Button
                        onClick={handleAddLink}
                        disabled={addingLink || !newLinkUrl.trim()}
                        variant="outline"
                        className="border-emerald-600 text-emerald-700 whitespace-nowrap bg-white"
                      >
                        {addingLink ? (
                          <Loader2 className="animate-spin w-4 h-4 mr-2" />
                        ) : (
                          <LinkIcon className="w-4 h-4 mr-2" />
                        )}{" "}
                        Add Link
                      </Button>
                    </div>
                  </div>

                  {/* Horizontal Divider */}
                  <div className="h-px bg-slate-200" />

                  {/* Add Text Note */}
                  <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-start">
                    <input
                      type="text"
                      placeholder="Note Title (optional)..."
                      value={newNoteTitle}
                      onChange={(e) => setNewNoteTitle(e.target.value)}
                      className="w-full sm:w-1/4 border p-2 rounded-lg outline-none text-sm focus:border-emerald-500 bg-white"
                    />
                    <textarea
                      placeholder="Write outfit notes, measurements, tailor details, or reminders..."
                      value={newNoteContent}
                      onChange={(e) => setNewNoteContent(e.target.value)}
                      rows={2}
                      className="flex-1 border p-2 rounded-lg outline-none text-sm focus:border-emerald-500 bg-white resize-y min-h-[40px]"
                    />
                    <Button
                      onClick={handleAddNote}
                      disabled={addingNote || !newNoteContent.trim()}
                      variant="outline"
                      className="border-emerald-600 text-emerald-700 whitespace-nowrap bg-white sm:self-end"
                    >
                      {addingNote ? (
                        <Loader2 className="animate-spin w-4 h-4 mr-2" />
                      ) : (
                        <FileText className="w-4 h-4 mr-2" />
                      )}{" "}
                      Add Text
                    </Button>
                  </div>
                </div>
              )}

              {/* Items Grid (Images, Links & Text Notes) */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 pt-2">
                {activeItems.length === 0 ? (
                  <div className="col-span-full p-8 text-center text-slate-400 border-2 border-dashed rounded-xl bg-slate-50">
                    No images, links, or notes added for {activeTab} yet.
                  </div>
                ) : (
                  activeItems.map((item) => {
                    if (item.item_type === "link") {
                      return (
                        <Card
                          key={item.id}
                          className="relative group p-4 border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between bg-emerald-50/30"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-emerald-700 font-semibold text-xs uppercase tracking-wide">
                              <LinkIcon className="w-3.5 h-3.5" /> Link Item
                            </div>
                            <a
                              href={item.content}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-medium text-slate-800 hover:text-emerald-700 line-clamp-3 flex items-start gap-1 break-words hyphens-auto"
                            >
                              {item.text || item.content}
                              <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                            </a>
                          </div>

                          <div className="flex justify-end gap-1.5 mt-4 pt-2 border-t border-slate-100">
                            <button
                              onClick={(e) => openEditModal(e, item)}
                              className="bg-white/90 hover:bg-white text-slate-700 p-1.5 rounded-full shadow-sm transition-colors border"
                              title="Edit Link"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => handleDeleteItemClick(e, item.id)}
                              className="bg-red-500 hover:bg-red-600 text-white p-1.5 rounded-full shadow-sm transition-colors"
                              title="Delete Link"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </Card>
                      );
                    }

                    if (item.item_type === "note") {
                      return (
                        <Card
                          key={item.id}
                          className="relative group p-4 border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between bg-amber-50/40"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-amber-700 font-semibold text-xs uppercase tracking-wide">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {item.text || "Text Note"}
                              </span>
                            </div>
                            <p className="text-sm text-slate-700 whitespace-pre-wrap break-words hyphens-auto">
                              {renderTextWithLinks(item.content)}
                            </p>
                          </div>

                          <div className="flex justify-end gap-1.5 mt-4 pt-2 border-t border-amber-100/80">
                            <button
                              onClick={(e) => openEditModal(e, item)}
                              className="bg-white/90 hover:bg-white text-slate-700 p-1.5 rounded-full shadow-sm transition-colors border"
                              title="Edit Note"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => handleDeleteItemClick(e, item.id)}
                              className="bg-red-500 hover:bg-red-600 text-white p-1.5 rounded-full shadow-sm transition-colors"
                              title="Delete Note"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </Card>
                      );
                    }

                    return (
                      <Card
                        key={item.id}
                        onClick={() => handleImageClick(item)}
                        className="relative group p-2 overflow-hidden border-slate-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow flex flex-col justify-between"
                      >
                        <div>
                          <div className="relative overflow-hidden rounded">
                            <img
                              src={item.content}
                              alt={item.text || "Outfit"}
                              className="w-full h-56 object-cover rounded group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white pointer-events-none">
                              <Maximize2 className="w-6 h-6" />
                            </div>
                          </div>

                          {item.text && item.text !== "Outfit Image" && (
                            <p
                              className="mt-2 text-xs font-medium text-slate-700 px-1 break-words hyphens-auto line-clamp-3"
                              title={item.text}
                            >
                              {renderTextWithLinks(item.text)}
                            </p>
                          )}
                        </div>

                        <div className="absolute top-3 right-3 flex gap-1.5 opacity-90 md:opacity-0 group-hover:opacity-100 transition-all z-10">
                          <button
                            onClick={(e) => openEditModal(e, item)}
                            className="bg-white/90 hover:bg-white text-slate-700 p-1.5 rounded-full shadow-md transition-colors"
                            title="Edit Image or Caption"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => handleDeleteItemClick(e, item.id)}
                            className="bg-red-500 hover:bg-red-600 text-white p-1.5 rounded-full shadow-md transition-colors"
                            title="Delete Photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </Card>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <div className="p-12 mt-6 text-center text-slate-500 bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl">
              <Plus className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium">
                Please add a category tab to start uploading outfits.
              </p>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* --- UNIFIED DELETE CONFIRMATION MODAL --- */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-slate-900">
              Confirm Deletion
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 text-slate-600">
            {deleteTarget?.type === "item"
              ? "Are you sure you want to delete this item? This action cannot be undone."
              : `Are you sure you want to delete the "${deleteTarget?.name}" category and all its images, links, and notes? This action cannot be undone.`}
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleConfirmDelete}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* --- EDIT CAPTION & IMAGE MODAL --- */}
      <Dialog
        open={!!editingItem}
        onOpenChange={(open) => !open && setEditingItem(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Outfit Card</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 my-2">
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">
                Image Preview
              </label>
              <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-50 h-48 flex items-center justify-center">
                <img
                  src={editPreviewUrl || editingItem?.content}
                  alt="Edit preview"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">
                Replace Image File
              </label>
              <input
                type="file"
                ref={editFileInputRef}
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    const file = e.target.files[0];
                    setEditFile(file);
                    setEditPreviewUrl(URL.createObjectURL(file));
                  }
                }}
              />
              <Button
                variant="outline"
                onClick={() => editFileInputRef.current?.click()}
                className="w-full text-xs text-slate-600"
              >
                <ImageIcon className="w-3.5 h-3.5 mr-2" />
                {editFile ? editFile.name : "Choose New Image"}
              </Button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">
                Caption
              </label>
              <input
                type="text"
                placeholder="Enter caption..."
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                className="w-full border p-2 rounded-lg outline-none text-sm focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <Button variant="ghost" onClick={() => setEditingItem(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveEdit}
              disabled={savingEdit}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {savingEdit ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : null}{" "}
              Save Changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* --- EDIT TEXT NOTE MODAL --- */}
      <Dialog
        open={!!editingNote}
        onOpenChange={(open) => !open && setEditingNote(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Text Note</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 my-2">
            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">
                Title (optional)
              </label>
              <input
                type="text"
                placeholder="Enter note title..."
                value={editNoteTitle}
                onChange={(e) => setEditNoteTitle(e.target.value)}
                className="w-full border p-2 rounded-lg outline-none text-sm focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">
                Note Text
              </label>
              <textarea
                placeholder="Write your note..."
                value={editNoteContent}
                onChange={(e) => setEditNoteContent(e.target.value)}
                rows={4}
                className="w-full border p-2 rounded-lg outline-none text-sm focus:border-emerald-500 resize-y"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <Button variant="ghost" onClick={() => setEditingNote(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveNoteEdit}
              disabled={savingNoteEdit || !editNoteContent.trim()}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {savingNoteEdit ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : null}{" "}
              Save Changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* --- FULL SCREEN PHOTO LIGHTBOX WITH ARROW & KEYBOARD NAVIGATION --- */}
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
            <span className="text-xs font-medium bg-white/15 px-2.5 py-1 rounded-full">
              {previewIndex + 1} / {allPhotos.length}
            </span>
            <button
              type="button"
              onClick={() => setPreviewIndex(null)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              title="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Center Image with Left/Right Arrows */}
          <div className="relative flex-1 flex items-center justify-center my-4 max-w-6xl w-full mx-auto min-h-0">
            {allPhotos.length > 1 && (
              <button
                type="button"
                onClick={handlePrevPhoto}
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
              <img
                key={activePreviewItem.id}
                src={activePreviewItem.content}
                alt={activePreviewItem.text || "Full Outfit Preview"}
                className="max-h-[75vh] max-w-full object-contain rounded-lg shadow-2xl select-none"
              />
            </div>

            {allPhotos.length > 1 && (
              <button
                type="button"
                onClick={handleNextPhoto}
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
                {activePreviewItem.tabName}
              </span>
              <span className="text-xs font-medium bg-white/15 text-white/90 px-3 py-1 rounded-full capitalize">
                {rawName}
              </span>
            </div>

            {activePreviewItem.text &&
              activePreviewItem.text !== "Outfit Image" && (
                <p className="text-sm text-white/90 bg-white/10 px-4 py-2 rounded-lg inline-block break-words hyphens-auto">
                  {activePreviewItem.text}
                </p>
              )}
          </div>
        </div>
      )}
    </div>
  );
}