"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Plus, CheckCircle2, Trash2, Phone, Pencil, Handshake, 
  X, Link as LinkIcon, ChevronUp, ChevronDown, Pin, 
  MessageCircle, Search, List, FileText, Image as ImageIcon, Upload, Loader2 
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useVendors } from "@/hooks/useVendors";
import { defaultEvents } from "@/components/layout/leftsidebar";

interface EventItem {
  id?: string;
  name: string;
  date?: string;
  place?: string;
  link: string;
  color: string;
}

type BookingStatus = 'In Progress' | 'Confirmed' | 'Canceled';

interface AttachedFile {
  name: string;
  url: string;
  type?: 'pdf' | 'image';
}

interface ContactPerson {
  name: string;
  phone: string;
  whatsapp: string;
  sameAsPhone: boolean;
}

const emptyContact: ContactPerson = {
  name: "",
  phone: "",
  whatsapp: "",
  sameAsPhone: true,
};

interface VendorOption {
  id: string;
  name: string;
  status: BookingStatus;
  estimatedCost?: number;
  contacts?: ContactPerson[];
  links?: string;
  comments?: string;
  attachedPdfs?: AttachedFile[]; 
  events?: string[];
}

const initialCategories = [
  "Venue", "Wedding Planner", "Panditji", "Decorator", "Makeup Artist", "Nail Artist",
  "Photographer/Videographer/Content Creater", "Mehendi Artist", "DJ / Music / Band", "Transport / Cars",
  "Invitations", "Wedding Favors", "Bhajan Jamming"
];

const statusOrder: Record<BookingStatus, number> = {
  'Confirmed': 1,
  'In Progress': 2,
  'Canceled': 3,
};

const normalizeStatus = (status: string): BookingStatus => {
  if (status === 'Confirmed') return 'Confirmed';
  if (status === 'Canceled' || status === 'Cancelled') return 'Canceled';
  return 'In Progress';
};

const getStatusSelectClasses = (status: BookingStatus) => {
  if (status === 'Confirmed') return "bg-emerald-100 text-emerald-800 border-emerald-300";
  if (status === 'Canceled') return "bg-red-100 text-red-800 border-red-300";
  return "bg-white text-slate-700 border-slate-300";
};

const LinkPreview = ({ url }: { url: string }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.status === "success") {
          setData(json.data);
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [url]);

  if (loading) {
    return <div className="animate-pulse bg-slate-100 h-20 rounded-lg border border-slate-200 w-full mt-2"></div>;
  }

  if (!data) return null; 

  const domain = new URL(url).hostname.replace('www.', '');

  return (
    <a 
      href={url} 
      target="_blank" 
      rel="noopener noreferrer" 
      className="flex items-stretch mt-2 border border-slate-200 rounded-lg overflow-hidden hover:bg-slate-50 transition-colors bg-white group shadow-sm no-underline max-w-sm"
      onClick={(e) => e.stopPropagation()}
    >
      {data.image?.url ? (
        <div className="w-20 sm:w-24 flex-shrink-0 border-r border-slate-100">
          <img src={data.image.url} alt={data.title} className="w-full h-full object-cover" />
        </div>
      ) : (
        <div className="w-20 sm:w-24 flex-shrink-0 border-r border-slate-100 bg-slate-50 flex items-center justify-center text-slate-300">
          <LinkIcon className="w-6 h-6" />
        </div>
      )}
      <div className="p-2 sm:p-3 flex flex-col justify-center overflow-hidden flex-1">
        <h4 className="text-xs font-semibold text-slate-800 truncate group-hover:text-emerald-700 transition-colors">
          {data.title || domain}
        </h4>
        <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{data.description}</p>
        <span className="text-[9px] text-slate-400 mt-1 truncate uppercase tracking-wider">{domain}</span>
      </div>
    </a>
  );
};

const renderTextWithLinks = (text: string) => {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  const extractedUrls = text.match(urlRegex) || [];

  return (
    <div className="space-y-2">
      <div className="whitespace-pre-wrap break-words">
        {parts.map((part, index) => {
          if (part.match(urlRegex)) {
            return (
              <a 
                key={index} 
                href={part} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-emerald-600 font-medium hover:underline break-all"
                onClick={(e) => e.stopPropagation()} 
              >
                {part}
              </a>
            );
          }
          return <span key={index}>{part}</span>;
        })}
      </div>
      
      {extractedUrls.length > 0 && (
        <div className="flex flex-col gap-2 pt-1">
          {extractedUrls.map((url, idx) => (
            <LinkPreview key={idx} url={url} />
          ))}
        </div>
      )}
    </div>
  );
};

const getWhatsAppUrl = (phone: string) => {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = `91${digits.slice(1)}`;
  } else if (digits.length === 10) {
    digits = `91${digits}`;
  }
  return `https://wa.me/${digits}`;
};

function VendorsTracker() {
  const { dbVendors, loading: vendorsLoading, fetchData: fetchVendors } = useVendors();

  const [searchQuery, setSearchQuery] = useState("");
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [hiddenCategories, setHiddenCategories] = useState<string[]>([]);
  const [pinnedCategoriesList, setPinnedCategoriesList] = useState<string[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);

  const [editingCategoryTitle, setEditingCategoryTitle] = useState<string | null>(null);
  const [editCategoryInput, setEditCategoryInput] = useState("");

  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);

  const [newOptionName, setNewOptionName] = useState("");
  const [newOptionStatus, setNewOptionStatus] = useState<BookingStatus>("In Progress");
  const [newEstimatedCost, setNewEstimatedCost] = useState<string>("");
  const [newContacts, setNewContacts] = useState<ContactPerson[]>([{ ...emptyContact }]);
  const [newLinks, setNewLinks] = useState("");
  const [newComments, setNewComments] = useState("");
  const [newAttachedPdfs, setNewAttachedPdfs] = useState<AttachedFile[]>([]);
  const [newSelectedEvents, setNewSelectedEvents] = useState<string[]>([]);

  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [editOptionName, setEditOptionName] = useState("");
  const [editEstimatedCost, setEditEstimatedCost] = useState<string>("");
  const [editContacts, setEditContacts] = useState<ContactPerson[]>([{ ...emptyContact }]);
  const [editLinks, setEditLinks] = useState("");
  const [editComments, setEditComments] = useState("");
  const [editOptionStatus, setEditOptionStatus] = useState<BookingStatus>("In Progress"); 
  const [editAttachedPdfs, setEditAttachedPdfs] = useState<AttachedFile[]>([]);
  const [editSelectedEvents, setEditSelectedEvents] = useState<string[]>([]);

  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<'in_progress' | 'completed' | 'all'>('in_progress');

  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<{ name: string; count: number } | null>(null);

  const [availableEvents, setAvailableEvents] = useState<EventItem[]>(defaultEvents);

  const fetchEvents = async () => {
    const { data, error } = await supabase.from("events").select("*");
    if (error) {
      console.error("Error fetching events:", error);
      return;
    }
    if (data) {
      const dbEventLinks = data.map((evt: EventItem) => evt.link);
      const untouchedDefaults = defaultEvents.filter(
        (evt) => !dbEventLinks.includes(evt.link)
      );
      const combinedEvents = [...untouchedDefaults, ...data].sort((a, b) => {
        const dateA = a.date || "9999-12-31";
        const dateB = b.date || "9999-12-31";
        return dateA.localeCompare(dateB);
      });
      setAvailableEvents(combinedEvents);
    }
  };

  const fetchCategories = async () => {
    setCategoriesLoading(true);
    const { data, error } = await supabase
      .from('vendor_categories')
      .select('*')
      .order('order_index', { ascending: true }) 
      .order('created_at', { ascending: true });
    
    if (error) {
      console.error("Error fetching categories:", error);
    } else if (data) {
      const hidden = data.filter(c => c.is_hidden).map(c => c.category_name);
      const custom = data.filter(c => c.is_custom && !c.is_hidden).map(c => c.category_name);
      const pinned = data.filter(c => c.is_pinned && !c.is_hidden).map(c => c.category_name);
      const savedOrder = data.filter(c => !c.is_hidden).map(c => c.category_name);
      
      setHiddenCategories(hidden);
      setCustomCategories(custom);
      setPinnedCategoriesList(pinned);
      setCategoryOrder(savedOrder);
    }
    setCategoriesLoading(false);
  };

  useEffect(() => {
    fetchCategories();
    fetchEvents();
  }, []);

  const allCategories = useMemo(() => {
    return Array.from(new Set([
      ...initialCategories,
      ...customCategories,
      ...(dbVendors?.map((v: any) => v.category) || [])
    ])).filter(c => !hiddenCategories.includes(c));
  }, [customCategories, dbVendors, hiddenCategories]);

  const orderedCategories = useMemo(() => {
    return allCategories.slice().sort((a, b) => {
      const iA = categoryOrder.indexOf(a);
      const iB = categoryOrder.indexOf(b);
      
      if (iA !== -1 && iB !== -1) return iA - iB;
      if (iA !== -1) return -1;
      if (iB !== -1) return 1;
      return 0;
    });
  }, [allCategories, categoryOrder]);

  const rawDisplayCategories = useMemo(() => {
    return orderedCategories.map((categoryName) => {
      let matches: VendorOption[] = dbVendors
        ?.filter((v) => v.category === categoryName)
        .map((v: any) => {
          const maxContacts = Math.max(
            (v.contact_numbers || []).length,
            (v.whatsapp_numbers || []).length
          );

          const processedContacts: ContactPerson[] = Array.from({ length: maxContacts }, (_, idx) => {
            const phone = v.contact_numbers?.[idx] || "";
            const name = v.contact_names?.[idx] || "";
            const hasWhatsappCol = Array.isArray(v.whatsapp_numbers);
            const whatsapp = hasWhatsappCol ? (v.whatsapp_numbers[idx] || "") : phone;
            const sameAsPhone = !hasWhatsappCol || (phone !== "" && whatsapp === phone);
            return { name, phone, whatsapp, sameAsPhone };
          });

          return {
            id: v.id,
            name: v.assigned_vendor || "Unnamed Vendor",
            status: normalizeStatus(v.status),
            estimatedCost: v.estimated_cost || 0,
            contacts: processedContacts,
            links: v.notes || "",
            comments: v.comments || "",
            attachedPdfs: v.attached_pdfs || [],
            events: v.events || [],
          };
        }) || [];
        
      if (searchQuery.trim() !== "") {
        const query = searchQuery.toLowerCase();
        const matchesCategory = categoryName.toLowerCase().includes(query);
        if (!matchesCategory) {
          matches = matches.filter((opt) => 
            opt.name.toLowerCase().includes(query) ||
            opt.status.toLowerCase().includes(query) ||
            opt.links?.toLowerCase().includes(query) ||
            opt.comments?.toLowerCase().includes(query) ||
            opt.contacts?.some(
              (c) =>
                c.name.toLowerCase().includes(query) ||
                c.phone.toLowerCase().includes(query) ||
                c.whatsapp.toLowerCase().includes(query)
            )
          );
        }
      }
      
      matches = matches.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
      
      const visibleOptions = matches.filter((opt) => opt.status !== "Canceled");
      const confirmedOptions = matches.filter((opt) => opt.status === "Confirmed");
      const hasConfirmed = confirmedOptions.length > 0;
      
      const isManuallyPinned = pinnedCategoriesList.includes(categoryName);
      const isPinned = isManuallyPinned;

      return {
        name: categoryName,
        options: matches,
        visibleOptions,
        confirmedOptions,
        hasConfirmed,
        isManuallyPinned,
        isPinned
      };
    }).filter(cat => {
      if (searchQuery.trim() === "") return true;
      const query = searchQuery.toLowerCase();
      return cat.name.toLowerCase().includes(query) || cat.visibleOptions.length > 0;
    });
  }, [orderedCategories, dbVendors, pinnedCategoriesList, searchQuery]);

  const pinnedGroup = useMemo(
    () => rawDisplayCategories.filter((c) => c.isPinned),
    [rawDisplayCategories]
  );

  const unpinnedGroup = useMemo(() => {
    const unpinned = rawDisplayCategories.filter((c) => !c.isPinned);
    const withOptions = unpinned.filter((c) => c.visibleOptions.length > 0);
    const withoutOptions = unpinned.filter((c) => c.visibleOptions.length === 0);
    return [...withOptions, ...withoutOptions];
  }, [rawDisplayCategories]);

  const displayCategories = useMemo(
    () => [...pinnedGroup, ...unpinnedGroup],
    [pinnedGroup, unpinnedGroup]
  );

  const currentCategoryData = useMemo(
    () => displayCategories.find((c) => c.name === editingCategory),
    [displayCategories, editingCategory]
  );

  const inProgressCategories = useMemo(
    () => displayCategories.filter((c) => !c.hasConfirmed),
    [displayCategories]
  );

  const completedCategories = useMemo(
    () => displayCategories.filter((c) => c.hasConfirmed),
    [displayCategories]
  );

  const currentTabCategories = useMemo(() => {
    if (activeTab === 'all') return [...completedCategories, ...inProgressCategories];
    if (activeTab === 'in_progress') return inProgressCategories;
    return completedCategories;
  }, [activeTab, inProgressCategories, completedCategories]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean = false) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    setIsUploading(true);
    const uploadedFiles: AttachedFile[] = [];

    for (const file of Array.from(files)) {
      const fileExt = file.name.split('.').pop()?.toLowerCase();
      const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic'].includes(fileExt || '');
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `files/${fileName}`;

      const { error } = await supabase.storage
        .from('vendor_documents')
        .upload(filePath, file);

      if (error) {
        console.error("Upload error: ", error);
        alert(`Failed to upload ${file.name}`);
        continue;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('vendor_documents')
        .getPublicUrl(filePath);

      uploadedFiles.push({ name: file.name, url: publicUrl, type: isImage ? 'image' : 'pdf' });
    }

    if (isEdit) {
      setEditAttachedPdfs(prev => [...prev, ...uploadedFiles]);
    } else {
      setNewAttachedPdfs(prev => [...prev, ...uploadedFiles]);
    }
    
    setIsUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removePdf = (index: number, isEdit: boolean) => {
    if (isEdit) {
      setEditAttachedPdfs(prev => prev.filter((_, i) => i !== index));
    } else {
      setNewAttachedPdfs(prev => prev.filter((_, i) => i !== index));
    }
  };

  const handleTogglePin = async (categoryName: string, currentPinnedState: boolean) => {
    const newPinnedState = !currentPinnedState;
    const { error } = await supabase.from('vendor_categories').upsert({
      category_name: categoryName,
      is_pinned: newPinnedState,
      is_hidden: false,
      is_custom: !initialCategories.includes(categoryName)
    }, { onConflict: 'category_name' });

    if (error) {
      console.error("Error updating pin state:", error);
    } else {
      await fetchCategories();
    }
  };

  const handleMoveCategory = async (categoryName: string, direction: 'up' | 'down', isPinnedGroup: boolean) => {
    const group = isPinnedGroup ? pinnedGroup : unpinnedGroup;
    const currentIndex = group.findIndex((c) => c.name === categoryName);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;

    if (targetIndex < 0 || targetIndex >= group.length) return;

    const groupNames = group.map(c => c.name);
    const [movedItem] = groupNames.splice(currentIndex, 1);
    groupNames.splice(targetIndex, 0, movedItem);

    const newPinnedNames = isPinnedGroup ? groupNames : pinnedGroup.map(c => c.name);
    const newUnpinnedNames = !isPinnedGroup ? groupNames : unpinnedGroup.map(c => c.name);
    
    const updatedFullOrder = [...newPinnedNames, ...newUnpinnedNames];
    setCategoryOrder(updatedFullOrder);

    const updates = updatedFullOrder.map((cat, idx) => ({
      category_name: cat,
      order_index: idx,
      is_hidden: false,
      is_pinned: pinnedCategoriesList.includes(cat),
      is_custom: !initialCategories.includes(cat)
    }));

    const { error } = await supabase.from('vendor_categories').upsert(updates, { onConflict: 'category_name' });
    if (error) console.error("Error saving new order:", error);
    else await fetchCategories();
  };

  const handleAddCustomCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (trimmed) {
      const updatedOrder = Array.from(new Set([trimmed, ...orderedCategories.filter(c => c !== trimmed)]));
      const updates = updatedOrder.map((cat, idx) => ({
        category_name: cat,
        order_index: idx,
        is_hidden: false,
        is_pinned: pinnedCategoriesList.includes(cat),
        is_custom: !initialCategories.includes(cat)
      }));

      const { error } = await supabase.from('vendor_categories').upsert(updates, { onConflict: 'category_name' });
      if (error) alert("Failed to add category.");
      else await fetchCategories();
    }
    setNewCategoryName("");
    setIsAddCategoryOpen(false);
  };

  const handleSaveCategoryName = async (oldName: string) => {
    const newName = editCategoryInput.trim();
    if (!newName || newName === oldName) return setEditingCategoryTitle(null);
    if (allCategories.includes(newName)) return alert("A category with this name already exists.");

    const currentIndex = categoryOrder.indexOf(oldName);
    const isCurrentlyPinned = pinnedCategoriesList.includes(oldName);

    const { error: vendorUpdateError } = await supabase.from('vendors').update({ category: newName }).eq('category', oldName);
    if (vendorUpdateError) return alert("Failed to update category name on existing vendors.");

    if (initialCategories.includes(oldName)) {
      await supabase.from('vendor_categories').upsert(
        { category_name: oldName, is_hidden: true, is_custom: false },
        { onConflict: 'category_name' }
      );
    } else {
      await supabase.from('vendor_categories').delete().eq('category_name', oldName);
    }

    await supabase.from('vendor_categories').upsert(
      { category_name: newName, order_index: currentIndex > -1 ? currentIndex : 0, is_hidden: false, is_pinned: isCurrentlyPinned, is_custom: true },
      { onConflict: 'category_name' }
    );

    setCategoryOrder(prev => prev.map(name => name === oldName ? newName : name));
    setEditingCategoryTitle(null);
    await fetchCategories();
    await fetchVendors();
  };

  const confirmCategoryDelete = async () => {
    if (!categoryToDelete) return;
    const { name: categoryName, count: vendorCount } = categoryToDelete;

    if (vendorCount > 0) {
      const { error: vendorError } = await supabase.from("vendors").delete().eq("category", categoryName);
      if (vendorError) {
        alert("Failed to delete category vendors.");
        return setCategoryToDelete(null);
      }
    }

    const { error: catError } = await supabase.from('vendor_categories').upsert({
      category_name: categoryName,
      is_hidden: true,
      is_custom: !initialCategories.includes(categoryName)
    }, { onConflict: 'category_name' });

    if (catError) alert("Failed to delete category.");
    else {
      setCategoryOrder(prev => prev.filter(name => name !== categoryName)); 
      await fetchCategories();
      await fetchVendors();
    }
    setCategoryToDelete(null);
  };

  const openDialog = (categoryName: string) => {
    setEditingCategory(categoryName);
    setNewOptionName("");
    setNewOptionStatus("In Progress");
    setNewEstimatedCost("");
    setNewContacts([{ ...emptyContact }]);
    setNewLinks("");
    setNewComments("");
    setNewAttachedPdfs([]);
    setNewSelectedEvents([]);
    setEditingOptionId(null);
    setIsDialogOpen(true);
  };

  const handleAddOption = async () => {
    if (!newOptionName.trim() || !editingCategory) return;
    
    const validContacts = newContacts.filter(
      (c) => c.phone.trim() !== "" || (!c.sameAsPhone && c.whatsapp.trim() !== "")
    );
    const phones = validContacts.map((c) => c.phone.trim());
    const names = validContacts.map((c) => c.name.trim());
    const whatsapps = validContacts.map((c) =>
      c.sameAsPhone ? c.phone.trim() : c.whatsapp.trim()
    );
    
    const { error } = await supabase.from("vendors").insert({
      category: editingCategory,
      assigned_vendor: newOptionName.trim(),
      status: newOptionStatus,
      estimated_cost: newEstimatedCost ? parseFloat(newEstimatedCost) : 0,
      contact_numbers: phones.length > 0 ? phones : null,
      contact_names: names.length > 0 ? names : null,
      whatsapp_numbers: whatsapps.length > 0 ? whatsapps : null,
      notes: newLinks.trim() || null,
      comments: newComments.trim() || null,
      attached_pdfs: newAttachedPdfs.length > 0 ? newAttachedPdfs : null,
      events: newSelectedEvents,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      console.error(error);
      return alert(`Failed to add vendor: ${error.message}`);
    }
    
    setNewOptionName("");
    setNewOptionStatus("In Progress");
    setNewEstimatedCost("");
    setNewContacts([{ ...emptyContact }]);
    setNewLinks("");
    setNewComments("");
    setNewAttachedPdfs([]);
    setNewSelectedEvents([]);
    await fetchVendors();
  };

  const startEditing = (opt: VendorOption) => {
    setEditingOptionId(opt.id);
    setEditOptionName(opt.name);
    setEditEstimatedCost(opt.estimatedCost ? opt.estimatedCost.toString() : "");
    setEditContacts(
      opt.contacts && opt.contacts.length > 0
        ? opt.contacts.map((c) => ({ ...c }))
        : [{ ...emptyContact }]
    );
    setEditLinks(opt.links || "");
    setEditComments(opt.comments || ""); 
    setEditOptionStatus(opt.status);
    setEditAttachedPdfs(opt.attachedPdfs || []);
    setEditSelectedEvents(opt.events || []);
  };

  const cancelEditing = () => {
    setEditingOptionId(null);
  };

  const saveEditedOption = async (optionId: string) => {
    if (!editOptionName.trim()) return;
    
    const validContacts = editContacts.filter(
      (c) => c.phone.trim() !== "" || (!c.sameAsPhone && c.whatsapp.trim() !== "")
    );
    const phones = validContacts.map((c) => c.phone.trim());
    const names = validContacts.map((c) => c.name.trim());
    const whatsapps = validContacts.map((c) =>
      c.sameAsPhone ? c.phone.trim() : c.whatsapp.trim()
    );
    
    const targetVendor = dbVendors?.find((v: any) => v.id === optionId);

    const { error } = await supabase.from("vendors").update({
      assigned_vendor: editOptionName.trim(),
      estimated_cost: editEstimatedCost ? parseFloat(editEstimatedCost) : 0,
      contact_numbers: phones.length > 0 ? phones : null,
      contact_names: names.length > 0 ? names : null,
      whatsapp_numbers: whatsapps.length > 0 ? whatsapps : null,
      notes: editLinks.trim() || null,
      comments: editComments.trim() || null,
      attached_pdfs: editAttachedPdfs.length > 0 ? editAttachedPdfs : null,
      status: editOptionStatus,
      events: editSelectedEvents,
      updated_at: new Date().toISOString(),
    }).eq("id", optionId);

    if (error) {
      console.error(error);
      return alert(`Failed to update vendor: ${error.message}`);
    }

    if (targetVendor && targetVendor.status === 'Confirmed' && editOptionStatus !== 'Confirmed') {
      const catName = targetVendor.category;
      const otherConfirmed = dbVendors?.filter(
        (v: any) => v.category === catName && v.id !== optionId && v.status === 'Confirmed'
      );
      if (!otherConfirmed || otherConfirmed.length === 0) {
        setPinnedCategoriesList(prev => prev.filter(c => c !== catName));
        await supabase.from("vendor_categories").update({ is_pinned: false }).eq("category_name", catName);
        fetchCategories(); 
      }
    }

    setIsDialogOpen(false);
    setEditingOptionId(null);
    await fetchVendors();
  };

  const handleStatusChange = async (optionId: string, status: BookingStatus) => {
    const targetVendor = dbVendors?.find((v: any) => v.id === optionId);
    await supabase.from("vendors").update({ status }).eq("id", optionId);

    if (targetVendor && targetVendor.status === 'Confirmed' && status !== 'Confirmed') {
      const catName = targetVendor.category;
      const otherConfirmed = dbVendors?.filter(
        (v: any) => v.category === catName && v.id !== optionId && v.status === 'Confirmed'
      );
      if (!otherConfirmed || otherConfirmed.length === 0) {
        setPinnedCategoriesList(prev => prev.filter(c => c !== catName));
        await supabase.from("vendor_categories").update({ is_pinned: false }).eq("category_name", catName);
        fetchCategories(); 
      }
    }
    await fetchVendors();
  };

  const confirmItemDelete = async () => {
    if (!itemToDelete) return;
    const optionId = itemToDelete;
    const targetVendor = dbVendors?.find((v: any) => v.id === optionId);

    const { error } = await supabase.from("vendors").delete().eq("id", optionId);
    if (error) return alert("Failed to delete.");

    if (targetVendor && targetVendor.status === 'Confirmed') {
      const catName = targetVendor.category;
      const otherConfirmed = dbVendors?.filter(
        (v: any) => v.category === catName && v.id !== optionId && v.status === 'Confirmed'
      );
      if (!otherConfirmed || otherConfirmed.length === 0) {
        setPinnedCategoriesList(prev => prev.filter(c => c !== catName));
        await supabase.from("vendor_categories").update({ is_pinned: false }).eq("category_name", catName);
        fetchCategories();
      }
    }
    setItemToDelete(null);
    await fetchVendors(); 
  };

  if (vendorsLoading || categoriesLoading) {
    return <div className="p-12 text-center text-emerald-600 font-medium">Loading Vendors...</div>;
  }

  const activeTabText = activeTab === 'all' ? '' : activeTab === 'in_progress' ? 'in progress ' : 'completed ';

  return (
    <>
      <div className="space-y-4 mb-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-serif font-bold text-emerald-900 flex items-center gap-3">
              <Handshake className="w-8 h-8 text-emerald-700" /> Vendors
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Keep track of options and confirmed selections of your wedding team.
            </p>
          </div>
          
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search vendors..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-emerald-500 shadow-sm"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            
            <Button 
              variant={activeTab === 'all' ? "default" : "outline"}
              size="sm" 
              onClick={() => setActiveTab('all')}
              className={`text-xs font-medium h-9 shadow-sm transition-colors whitespace-nowrap ${
                activeTab === 'all' 
                  ? "bg-slate-800 text-white hover:bg-slate-700" 
                  : "text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <List className="w-3.5 h-3.5 mr-1" /> All Categories
            </Button>

            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => setIsAddCategoryOpen(true)}
              className="text-xs font-medium text-emerald-700 border-emerald-200 hover:bg-emerald-50 h-9 shadow-sm transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Category
            </Button>
          </div>
        </div>
      </div>

      <Card className="col-span-full border-slate-200 shadow-sm">
        <CardContent className="pt-6">
          <div className="flex items-center gap-6 border-b border-slate-200 mb-6 px-1">
            <button
              onClick={() => setActiveTab('in_progress')}
              className={`pb-3 text-sm font-semibold transition-colors relative border-b-2 ${
                activeTab === 'in_progress' 
                  ? "text-emerald-700 border-emerald-600" 
                  : "text-slate-500 border-transparent hover:text-slate-800"
              }`}
            >
              In Progress ({inProgressCategories.length})
            </button>
            <button
              onClick={() => setActiveTab('completed')}
              className={`pb-3 text-sm font-semibold transition-colors relative border-b-2 ${
                activeTab === 'completed' 
                  ? "text-emerald-700 border-emerald-600" 
                  : "text-slate-500 border-transparent hover:text-slate-800"
              }`}
            >
              Confirmed ({completedCategories.length})
            </button>
          </div>

          {currentTabCategories.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm italic">
              {searchQuery ? `No ${activeTabText}vendors found matching "${searchQuery}".` : `No ${activeTabText}vendors right now.`}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {currentTabCategories.map((item) => {
                const hasConfirmed = item.hasConfirmed;

                return (
                  <div
                    key={item.name}
                    className={`group/category p-4 rounded-xl border transition-colors shadow-sm flex flex-col min-h-[140px] ${
                      hasConfirmed ? "border-emerald-200 bg-emerald-50/30" : "border-slate-100 bg-white hover:border-slate-300"
                    }`}
                  >
                    {editingCategoryTitle === item.name ? (
                      <div className="flex items-center gap-1.5 w-full mb-3">
                        <input 
                          type="text" 
                          value={editCategoryInput}
                          onChange={(e) => setEditCategoryInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveCategoryName(item.name);
                            if (e.key === 'Escape') setEditingCategoryTitle(null);
                          }}
                          className="flex-1 border border-emerald-500 p-1 rounded text-sm focus:outline-none"
                          autoFocus
                        />
                        <button onClick={() => handleSaveCategoryName(item.name)} className="p-1 text-emerald-600 bg-emerald-50 rounded border border-emerald-100 hover:bg-emerald-100">
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => setEditingCategoryTitle(null)} className="p-1 text-slate-400 bg-slate-100 rounded border border-slate-200 hover:bg-slate-200">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 mb-3 w-full border-b border-slate-100 pb-2">
                        <div className="flex justify-between items-center w-full">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              onClick={() => handleTogglePin(item.name, item.isManuallyPinned)}
                              className={`transition-colors p-1 rounded ${
                                item.isManuallyPinned
                                  ? "text-emerald-600 hover:bg-slate-100"
                                  : "text-slate-300 hover:text-slate-500 hover:bg-slate-100"
                              }`}
                              title={item.isManuallyPinned ? "Unpin category" : "Pin category to top"}
                            >
                              <Pin className={`w-3.5 h-3.5 ${item.isManuallyPinned ? "fill-emerald-600/20" : ""}`} />
                            </button>
                            <h3 className="font-semibold text-slate-800 text-base truncate">{item.name}</h3>
                          </div>

                          <Badge
                            className={`${
                              hasConfirmed
                                ? "bg-emerald-100 text-emerald-700"
                                : item.visibleOptions.length > 0
                                ? "bg-orange-100 text-orange-700"
                                : "bg-slate-100 text-slate-600"
                            } border-none shadow-none font-medium whitespace-nowrap ml-2`}
                          >
                            {hasConfirmed
                              ? `${item.confirmedOptions.length} Confirmed`
                              : item.visibleOptions.length > 0
                              ? `${item.visibleOptions.length} In Progress`
                              : "No Active Options"}
                          </Badge>
                        </div>

                        <div className="flex items-center justify-between text-xs pt-1">
                          <button
                            onClick={() => openDialog(item.name)}
                            className="text-emerald-700 font-medium hover:underline flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> 
                            {hasConfirmed ? "Manage" : item.options.length > 0 ? "Edit / Add Option" : "Add Options"}
                          </button>

                          <div className="flex items-center gap-2 text-slate-500">
                            <button
                              onClick={() => {
                                setEditingCategoryTitle(item.name);
                                setEditCategoryInput(item.name);
                              }}
                              className="hover:text-emerald-600 transition-colors"
                              title="Edit Category Name"
                            >
                              <Pencil className="w-3.5 h-3.5 inline" />
                            </button>
                            <span>•</span>
                            <button
                              onClick={() => setCategoryToDelete({ name: item.name, count: item.options.length })}
                              className="hover:text-red-500 transition-colors"
                              title="Delete Category"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                            <span>•</span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleMoveCategory(item.name, 'up', item.isPinned)}
                                disabled={
                                  item.isPinned 
                                    ? pinnedGroup.findIndex(c => c.name === item.name) === 0 
                                    : unpinnedGroup.findIndex(c => c.name === item.name) === 0
                                }
                                className="hover:text-emerald-600 disabled:opacity-30"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleMoveCategory(item.name, 'down', item.isPinned)}
                                disabled={
                                  item.isPinned 
                                  ? pinnedGroup.findIndex(c => c.name === item.name) === pinnedGroup.length - 1 
                                  : unpinnedGroup.findIndex(c => c.name === item.name) === unpinnedGroup.length - 1
                                }
                                className="hover:text-emerald-600 disabled:opacity-30"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-1 space-y-2">
                      {hasConfirmed ? (
                        <div className="space-y-2">
                          {item.confirmedOptions.map((vendor) => (
                            <div
                              key={vendor.id}
                              className="bg-emerald-100/60 p-2.5 rounded-lg border border-emerald-200 space-y-1 relative group/vendor"
                            >
                              <div className="flex flex-col gap-1.5">
                                <div className="flex items-start gap-2 text-emerald-900 font-semibold text-sm">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                                  <span className="break-words">{vendor.name}</span>
                                </div>

                                <div className="flex items-center justify-between gap-2 ml-6">
                                  <select
                                    value={vendor.status}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) => handleStatusChange(vendor.id, e.target.value as BookingStatus)}
                                    className={`text-[10px] px-1.5 py-0.5 rounded border font-medium outline-none cursor-pointer ${getStatusSelectClasses(vendor.status)}`}
                                  >
                                    <option value="In Progress">In Progress</option>
                                    <option value="Confirmed">Confirmed</option>
                                    <option value="Canceled">Canceled</option>
                                  </select>

                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => { openDialog(item.name); startEditing(vendor); }}
                                      className="p-1 text-emerald-700 hover:text-emerald-900 transition-colors"
                                      title="Edit Vendor"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => setItemToDelete(vendor.id)}
                                      className="p-1 text-red-500 hover:text-red-700 transition-colors"
                                      title="Delete Vendor"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {vendor.estimatedCost ? (
                                  <span className="text-xs text-emerald-800 font-medium ml-6 flex items-center">
                                    ₹{vendor.estimatedCost.toLocaleString("en-IN")}
                                  </span>
                                ) : null}
                              </div>

                              {vendor.events && vendor.events.length > 0 && (
                                <div className="flex flex-wrap gap-1 ml-6 mt-1">
                                  {vendor.events.map((eName: string) => {
                                    const ev = availableEvents.find((e) => e.name === eName);
                                    return (
                                      <span key={eName} className={`text-[9px] px-1.5 py-0.5 rounded text-white ${ev?.color || 'bg-slate-500'}`}>
                                        {eName}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}

                              {vendor.contacts && vendor.contacts.length > 0 && (
                                <div className="flex flex-col gap-1.5 text-xs text-emerald-800 ml-6 pt-1">
                                  {vendor.contacts.map((contact, i) => (
                                    <div key={i} className="flex items-center gap-2 flex-wrap">
                                      {contact.name && <span className="font-semibold">{contact.name}:</span>}
                                      {contact.phone && (
                                        <a
                                          href={`tel:${contact.phone}`}
                                          onClick={(e) => e.stopPropagation()}
                                          className="flex items-center gap-1 hover:underline"
                                          title="Call"
                                        >
                                          <Phone className="w-3 h-3" />
                                          {contact.phone}
                                        </a>
                                      )}
                                      {contact.whatsapp && (
                                        <a
                                          href={getWhatsAppUrl(contact.whatsapp)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-600/10 text-green-700 hover:bg-green-600/20 transition-colors text-[10px] font-medium"
                                          title="Chat on WhatsApp"
                                        >
                                          <MessageCircle className="w-3 h-3" />
                                          {contact.whatsapp !== contact.phone ? `WhatsApp: ${contact.whatsapp}` : "WhatsApp"}
                                        </a>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              
                              {vendor.links && (
                                 <div className="mt-2 text-[11px] text-emerald-800/80 bg-white/60 p-2 rounded border border-emerald-100/50">
                                   <strong>Links:</strong> {renderTextWithLinks(vendor.links)}
                                 </div>
                              )}

                              {vendor.comments && (
                                 <div className="mt-2 text-[11px] text-emerald-800/80 bg-white/60 p-2 rounded border border-emerald-100/50">
                                   <strong>Comments:</strong> {renderTextWithLinks(vendor.comments)}
                                 </div>
                              )}

                              {vendor.attachedPdfs && vendor.attachedPdfs.length > 0 && (
                                <div className="mt-2 flex flex-col gap-1.5 ml-6 border-t border-emerald-200/50 pt-2">
                                  {vendor.attachedPdfs.map((file, idx) => (
                                    <a 
                                      key={idx} 
                                      href={file.url} 
                                      target="_blank" 
                                      rel="noreferrer" 
                                      className="flex items-center gap-1.5 text-[11px] text-emerald-700 hover:text-emerald-900 transition-colors"
                                    >
                                      {file.type === 'image' ? <ImageIcon className="w-3.5 h-3.5 shrink-0" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
                                      <span className="truncate">{file.name}</span>
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div>
                          {item.visibleOptions.length > 0 ? (
                            <div className="space-y-2">
                              {item.visibleOptions.map((opt) => (
                                <div key={opt.id} className="flex flex-col gap-1.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded border border-slate-100 relative group/vendor">
                                  <div className="flex flex-col gap-1.5">
                                    <span className="font-medium text-slate-700 text-sm break-words">{opt.name}</span>

                                    <div className="flex items-center justify-between gap-2">
                                      <select
                                        value={opt.status}
                                        onClick={(e) => e.stopPropagation()}
                                        onChange={(e) => handleStatusChange(opt.id, e.target.value as BookingStatus)}
                                        className={`text-[10px] px-1.5 py-0.5 rounded border font-medium outline-none cursor-pointer ${getStatusSelectClasses(opt.status)}`}
                                      >
                                        <option value="In Progress">In Progress</option>
                                        <option value="Confirmed">Confirmed</option>
                                        <option value="Canceled">Canceled</option>
                                      </select>

                                      <div className="flex items-center gap-0.5">
                                        <button
                                          onClick={() => { openDialog(item.name); startEditing(opt); }}
                                          className="p-1 text-slate-500 hover:text-emerald-700"
                                          title="Edit Vendor"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          onClick={() => setItemToDelete(opt.id)}
                                          className="p-1 text-slate-400 hover:text-red-600"
                                          title="Delete Vendor"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    {opt.estimatedCost ? (
                                      <span className="text-[11px] text-slate-500 flex items-center font-medium">
                                        ₹{opt.estimatedCost.toLocaleString("en-IN")}
                                      </span>
                                    ) : null}

                                    {opt.events && opt.events.length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {opt.events.map((eName: string) => {
                                          const ev = availableEvents.find((e) => e.name === eName);
                                          return (
                                            <span key={eName} className={`text-[9px] px-1.5 py-0.5 rounded text-white ${ev?.color || 'bg-slate-500'}`}>
                                              {eName}
                                            </span>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                  
                                  {opt.contacts && opt.contacts.length > 0 && (
                                    <div className="flex flex-col gap-1 pt-1">
                                      {opt.contacts.map((contact, i) => (
                                        <div key={i} className="flex items-center gap-2 flex-wrap text-[11px]">
                                          {contact.name && <span className="font-semibold text-slate-700">{contact.name}:</span>}
                                          {contact.phone && (
                                            <a
                                              href={`tel:${contact.phone}`}
                                              onClick={(e) => e.stopPropagation()}
                                              className="flex items-center gap-1 text-slate-500 hover:text-emerald-600 transition-colors"
                                              title="Call"
                                            >
                                              <Phone className="w-3 h-3" />
                                              {contact.phone}
                                            </a>
                                          )}
                                          {contact.whatsapp && (
                                            <a
                                              href={getWhatsAppUrl(contact.whatsapp)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-50 text-green-700 hover:bg-green-100 transition-colors text-[10px] font-medium"
                                              title="Chat on WhatsApp"
                                            >
                                              <MessageCircle className="w-3 h-3" />
                                              {contact.whatsapp !== contact.phone ? `WhatsApp: ${contact.whatsapp}` : "WhatsApp"}
                                            </a>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {opt.links && (
                                    <div className="mt-1 pt-1.5 border-t border-slate-200/60 text-[11px] text-slate-500">
                                      <strong>Links:</strong> {renderTextWithLinks(opt.links)}
                                    </div>
                                  )}
                                  
                                  {opt.comments && (
                                    <div className="mt-1 pt-1.5 border-t border-slate-200/60 text-[11px] text-slate-500">
                                      <strong>Comments:</strong> {renderTextWithLinks(opt.comments)}
                                    </div>
                                  )}

                                  {opt.attachedPdfs && opt.attachedPdfs.length > 0 && (
                                    <div className="mt-1 flex flex-col gap-1 pt-1.5 border-t border-slate-200/60">
                                      {opt.attachedPdfs.map((file, idx) => (
                                        <a 
                                          key={idx} 
                                          href={file.url} 
                                          target="_blank" 
                                          rel="noreferrer" 
                                          className="flex items-center gap-1.5 text-[11px] text-emerald-600 hover:text-emerald-800 transition-colors"
                                        >
                                          {file.type === 'image' ? <ImageIcon className="w-3 h-3 shrink-0" /> : <FileText className="w-3 h-3 shrink-0" />}
                                          <span className="truncate">{file.name}</span>
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400 italic">No options added yet.</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isAddCategoryOpen} onOpenChange={setIsAddCategoryOpen}>
        <DialogContent className="w-[95vw] sm:max-w-md max-h-[85dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Add Vendor Category</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <input
              type="text"
              placeholder="e.g. Caterer, Choreographer, Security..."
              className="w-full border border-slate-300 p-2.5 rounded-lg text-sm focus:outline-none focus:border-emerald-500"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddCustomCategory()}
              autoFocus
            />
            <Button onClick={handleAddCustomCategory} className="w-full bg-emerald-600 hover:bg-emerald-700">
              Add Category
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="w-[95vw] sm:max-w-xl p-4 sm:p-6 flex flex-col top-[5dvh] translate-y-0 sm:top-[50%] sm:-translate-y-1/2 max-h-[90dvh] overflow-y-auto overflow-x-hidden">
          <button type="button" aria-hidden="true" className="opacity-0 absolute w-0 h-0 pointer-events-none" />

          <DialogHeader>
            <DialogTitle>Manage {editingCategory} Options</DialogTitle>
          </DialogHeader>

          {editingOptionId ? (
            <div className="space-y-3 mt-2">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Edit Vendor</h4>
              <div className="space-y-2">
                <input
                  type="text"
                  className="w-full border border-emerald-500 p-2 rounded-lg text-sm focus:outline-none"
                  value={editOptionName}
                  onChange={(e) => setEditOptionName(e.target.value)}
                />
                
                <div className="flex gap-2">
                  <select
                    className={`w-1/2 border p-2 rounded-lg text-sm font-medium focus:outline-none ${getStatusSelectClasses(editOptionStatus)}`}
                    value={editOptionStatus}
                    onChange={(e) => setEditOptionStatus(e.target.value as BookingStatus)}
                  >
                    <option value="In Progress">In Progress</option>
                    <option value="Confirmed">Confirmed</option>
                    <option value="Canceled">Canceled</option>
                  </select>

                  <input
                    type="number"
                    placeholder="Est. Cost"
                    className="w-1/2 border border-emerald-500 p-2 rounded-lg text-sm focus:outline-none"
                    value={editEstimatedCost}
                    onChange={(e) => setEditEstimatedCost(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5 border border-slate-200 p-3 rounded-lg bg-slate-50/60">
                  <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Assign to Events
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {availableEvents.map((evt) => {
                      const isSelected = editSelectedEvents.includes(evt.name);
                      return (
                        <button
                          key={evt.id || evt.name}
                          type="button"
                          onClick={() => {
                            setEditSelectedEvents((prev) =>
                              isSelected ? prev.filter((e) => e !== evt.name) : [...prev, evt.name]
                            );
                          }}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
                            isSelected 
                              ? `${evt.color} text-white shadow-sm` 
                              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {isSelected ? "✓ " : "+ "}{evt.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 border border-slate-100 p-3 rounded-lg bg-slate-50/50">
                  <h4 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Contact Details</h4>
                  
                  {editContacts.map((contact, index) => (
                    <div key={index} className="space-y-1.5 bg-white p-2.5 rounded-lg border border-slate-200">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Name (Optional)"
                          className="w-1/3 border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500"
                          value={contact.name}
                          onChange={(e) => {
                            const updated = [...editContacts];
                            updated[index] = { ...updated[index], name: e.target.value };
                            setEditContacts(updated);
                          }}
                        />
                        <input
                          type="text"
                          placeholder={`Calling Phone ${index + 1}`}
                          className="flex-1 border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500"
                          value={contact.phone}
                          onChange={(e) => {
                            const updated = [...editContacts];
                            updated[index] = {
                              ...updated[index],
                              phone: e.target.value,
                              whatsapp: updated[index].sameAsPhone ? e.target.value : updated[index].whatsapp,
                            };
                            setEditContacts(updated);
                          }}
                        />
                        {editContacts.length > 1 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => setEditContacts(editContacts.filter((_, i) => i !== index))}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                        <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={contact.sameAsPhone}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              const updated = [...editContacts];
                              updated[index] = {
                                ...updated[index],
                                sameAsPhone: checked,
                                whatsapp: checked ? updated[index].phone : updated[index].whatsapp,
                              };
                              setEditContacts(updated);
                            }}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          Same number for WhatsApp
                        </label>

                        {!contact.sameAsPhone && (
                          <input
                            type="text"
                            placeholder="WhatsApp Number (leave blank if none)"
                            className="flex-1 border border-slate-300 p-1.5 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                            value={contact.whatsapp}
                            onChange={(e) => {
                              const updated = [...editContacts];
                              updated[index] = { ...updated[index], whatsapp: e.target.value };
                              setEditContacts(updated);
                            }}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-1"
                    onClick={() => setEditContacts([...editContacts, { ...emptyContact }])}
                  >
                    + Add Another Contact
                  </Button>
                </div>

                <textarea
                  placeholder="Links (Package details, portfolios, etc.)"
                  className="w-full border border-emerald-500 p-2 rounded-lg text-sm focus:outline-none resize-none"
                  rows={2}
                  value={editLinks}
                  onChange={(e) => setEditLinks(e.target.value)}
                />
                
                <textarea
                  placeholder="Comments (Feedback, ongoing conversation...)"
                  className="w-full border border-emerald-500 p-2 rounded-lg text-sm focus:outline-none resize-none"
                  rows={2}
                  value={editComments}
                  onChange={(e) => setEditComments(e.target.value)}
                />

                <div className="space-y-2 border border-emerald-500 p-3 rounded-lg bg-emerald-50/30">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                    Attached Documents & Photos
                    <label className={`cursor-pointer flex items-center gap-1 text-emerald-600 hover:text-emerald-700 transition-colors ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                      {isUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                      {isUploading ? 'Uploading...' : 'Upload'}
                      <input 
                        type="file" 
                        accept=".pdf,image/*" 
                        multiple
                        className="hidden" 
                        ref={fileInputRef}
                        onChange={(e) => handleFileUpload(e, true)}
                        disabled={isUploading}
                      />
                    </label>
                  </h4>
                  {editAttachedPdfs.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      {editAttachedPdfs.map((file, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-white border border-slate-200 p-2 rounded-md text-xs">
                          <a href={file.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-emerald-700 hover:underline truncate">
                            {file.type === 'image' ? <ImageIcon className="w-3.5 h-3.5 shrink-0" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
                            <span className="truncate">{file.name}</span>
                          </a>
                          <button onClick={() => removePdf(idx, true)} className="text-slate-400 hover:text-red-500 ml-2" title="Remove File">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No files attached.</p>
                  )}
                </div>

                <div className="flex justify-end gap-2 mt-2">
                  <button onClick={cancelEditing} className="px-3 py-1.5 text-xs bg-slate-200 text-slate-700 font-medium rounded-md hover:bg-slate-300 transition-colors">Cancel</button>
                  <button onClick={() => { saveEditedOption(editingOptionId); }} disabled={isUploading} className="px-3 py-1.5 text-xs bg-emerald-600 text-white font-medium rounded-md hover:bg-emerald-700 transition-colors disabled:opacity-50">Save Changes</button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-3 mt-2">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Current Options</h4>
                {currentCategoryData?.options.length === 0 ? (
                  <p className="text-sm text-slate-400 italic">No options added yet.</p>
                ) : (
                  <div className="space-y-2">
                    {currentCategoryData?.options.map((opt: VendorOption) => {
                      const isCanceled = opt.status === "Canceled";
                      const isConfirmed = opt.status === "Confirmed";

                      return (
                        <div
                          key={opt.id}
                          className={`p-2.5 rounded-lg border flex flex-col gap-1.5 transition-colors ${
                            isCanceled
                              ? "bg-red-50 border-red-200"
                              : isConfirmed
                              ? "bg-emerald-50/60 border-emerald-200"
                              : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <span
                            className={`text-sm font-medium break-words ${
                              isCanceled ? "text-red-700 line-through" : "text-slate-800"
                            }`}
                          >
                            {opt.name}
                          </span>

                          <div className="flex items-center justify-between gap-2">
                            <select
                              value={opt.status}
                              onChange={(e) => handleStatusChange(opt.id, e.target.value as BookingStatus)}
                              className={`text-xs p-1 rounded border font-medium outline-none cursor-pointer ${getStatusSelectClasses(opt.status)}`}
                            >
                              <option value="In Progress">In Progress</option>
                              <option value="Confirmed">Confirmed</option>
                              <option value="Canceled">Canceled</option>
                            </select>

                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => startEditing(opt)}
                                className="p-1 text-slate-400 hover:text-emerald-600 rounded bg-white border border-slate-200 transition-colors"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setItemToDelete(opt.id)}
                                className="p-1 text-slate-400 hover:text-red-600 rounded bg-white border border-slate-200 transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {opt.estimatedCost ? (
                            <span className={`text-xs ${isCanceled ? "text-red-500" : "text-slate-500"}`}>
                              ₹{opt.estimatedCost.toLocaleString("en-IN")}
                            </span>
                          ) : null}

                          {opt.events && opt.events.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {opt.events.map((eName: string) => {
                                const ev = availableEvents.find((e) => e.name === eName);
                                return (
                                  <span key={eName} className={`text-[9px] px-1.5 py-0.5 rounded text-white ${isCanceled ? "bg-red-300" : (ev?.color || 'bg-slate-500')}`}>
                                    {eName}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <hr className="my-3 border-slate-100" />

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Add New Option</h4>
                
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Vendor Name"
                      className="flex-1 border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500"
                      value={newOptionName}
                      onChange={(e) => setNewOptionName(e.target.value)}
                    />
                    <select
                      className={`shrink-0 w-[125px] border p-2 rounded-lg text-sm font-medium focus:outline-none focus:border-emerald-500 ${getStatusSelectClasses(newOptionStatus)}`}
                      value={newOptionStatus}
                      onChange={(e) => setNewOptionStatus(e.target.value as BookingStatus)}
                    >
                      <option value="In Progress">In Progress</option>
                      <option value="Confirmed">Confirmed</option>
                      <option value="Canceled">Canceled</option>
                    </select>
                  </div>

                  <input
                    type="number"
                    placeholder="Est. Cost (₹)"
                    className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500"
                    value={newEstimatedCost}
                    onChange={(e) => setNewEstimatedCost(e.target.value)}
                  />

                  <div className="space-y-1.5 border border-slate-200 p-3 rounded-lg bg-slate-50/60">
                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                      Assign to Events
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {availableEvents.map((evt) => {
                        const isSelected = newSelectedEvents.includes(evt.name);
                        return (
                          <button
                            key={evt.id || evt.name}
                            type="button"
                            onClick={() => {
                              setNewSelectedEvents((prev) =>
                                isSelected ? prev.filter((e) => e !== evt.name) : [...prev, evt.name]
                              );
                            }}
                            className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
                              isSelected 
                                ? `${evt.color} text-white shadow-sm` 
                                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            {isSelected ? "✓ " : "+ "}{evt.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 border border-slate-100 p-3 rounded-lg bg-slate-50/50">
                    <h4 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Contact Details</h4>
                    
                    {newContacts.map((contact, index) => (
                      <div key={index} className="space-y-1.5 bg-white p-2.5 rounded-lg border border-slate-200">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Name (Optional)"
                            className="w-1/3 border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500"
                            value={contact.name}
                            onChange={(e) => {
                              const updated = [...newContacts];
                              updated[index] = { ...updated[index], name: e.target.value };
                              setNewContacts(updated);
                            }}
                          />
                          <input
                            type="text"
                            placeholder={`Calling Phone ${index + 1}`}
                            className="flex-1 border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500"
                            value={contact.phone}
                            onChange={(e) => {
                              const updated = [...newContacts];
                              updated[index] = {
                                ...updated[index],
                                phone: e.target.value,
                                whatsapp: updated[index].sameAsPhone ? e.target.value : updated[index].whatsapp,
                              };
                              setNewContacts(updated);
                            }}
                          />

                          {newContacts.length > 1 && (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => setNewContacts(newContacts.filter((_, i) => i !== index))}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={contact.sameAsPhone}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                const updated = [...newContacts];
                                updated[index] = {
                                  ...updated[index],
                                  sameAsPhone: checked,
                                  whatsapp: checked ? updated[index].phone : updated[index].whatsapp,
                                };
                                setNewContacts(updated);
                              }}
                              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            Same number for WhatsApp
                          </label>

                          {!contact.sameAsPhone && (
                            <input
                              type="text"
                              placeholder="WhatsApp Number (leave blank if none)"
                              className="flex-1 border border-slate-300 p-1.5 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                              value={contact.whatsapp}
                              onChange={(e) => {
                                const updated = [...newContacts];
                                updated[index] = { ...updated[index], whatsapp: e.target.value };
                                setNewContacts(updated);
                              }}
                            />
                          )}
                        </div>
                      </div>
                    ))}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-1"
                      onClick={() => setNewContacts([...newContacts, { ...emptyContact }])}
                    >
                      + Add Another Contact
                    </Button>
                  </div>

                  <textarea
                    placeholder="Links (Package details, portfolios, etc.)"
                    className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500 resize-none"
                    rows={2}
                    value={newLinks}
                    onChange={(e) => setNewLinks(e.target.value)}
                  />

                  <textarea
                    placeholder="Comments (Feedback, ongoing conversation...)"
                    className="w-full border border-slate-300 p-2 rounded-lg text-sm focus:outline-none focus:border-emerald-500 resize-none"
                    rows={2}
                    value={newComments}
                    onChange={(e) => setNewComments(e.target.value)}
                  />

                  <div className="space-y-2 border border-slate-300 p-3 rounded-lg">
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                      Attach Documents & Photos
                      <label className={`cursor-pointer flex items-center gap-1 text-emerald-600 hover:text-emerald-700 transition-colors ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                        {isUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                        {isUploading ? 'Uploading...' : 'Upload'}
                        <input 
                          type="file" 
                          accept=".pdf,image/*" 
                          multiple
                          className="hidden" 
                          ref={fileInputRef}
                          onChange={(e) => handleFileUpload(e, false)}
                          disabled={isUploading}
                        />
                      </label>
                    </h4>
                    {newAttachedPdfs.length > 0 ? (
                      <div className="flex flex-col gap-1.5">
                        {newAttachedPdfs.map((file, idx) => (
                          <div key={idx} className="flex items-center justify-between bg-slate-50 border border-slate-200 p-2 rounded-md text-xs">
                            <a href={file.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-emerald-700 hover:underline truncate">
                              {file.type === 'image' ? <ImageIcon className="w-3.5 h-3.5 shrink-0" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
                              <span className="truncate">{file.name}</span>
                            </a>
                            <button onClick={() => removePdf(idx, false)} className="text-slate-400 hover:text-red-500 ml-2" title="Remove File">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No files attached.</p>
                    )}
                  </div>
                </div>

                <Button onClick={handleAddOption} disabled={isUploading} className="w-full bg-emerald-600 hover:bg-emerald-700 text-sm font-semibold transition-colors disabled:opacity-50">
                  <Plus className="w-4 h-4 mr-1" /> Save Vendor Option
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!itemToDelete} onOpenChange={(open) => !open && setItemToDelete(null)}>
        <DialogContent className="w-[95vw] sm:max-w-md max-h-[85dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-slate-600">Are you sure you want to delete this item? This action cannot be undone.</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setItemToDelete(null)}>Cancel</Button>
            <Button className="bg-red-500 hover:bg-red-600 text-white" onClick={confirmItemDelete}>
              Delete Item
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!categoryToDelete} onOpenChange={(open) => !open && setCategoryToDelete(null)}>
        <DialogContent className="w-[95vw] sm:max-w-md max-h-[85dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-slate-600">
              Are you sure you want to delete the <strong>"{categoryToDelete?.name}"</strong> category{categoryToDelete && categoryToDelete.count > 0 ? ` and its ${categoryToDelete.count} vendor(s)` : ""}? This action cannot be undone.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCategoryToDelete(null)}>Cancel</Button>
            <Button className="bg-red-500 hover:bg-red-600 text-white" onClick={confirmCategoryDelete}>
              Delete Category
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function VendorsPage() {
  return (
    <div className="p-6 md:p-12 max-w-[1600px] mx-auto space-y-6 h-full flex flex-col">
      <VendorsTracker />
    </div>
  );
}