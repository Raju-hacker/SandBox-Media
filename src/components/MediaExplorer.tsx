/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo, useEffect } from "react";
import { 
  Search, Grid, List, FolderPlus, Folder, FolderOpen, 
  Trash2, Star, Tag, Filter, Download, MoreVertical, 
  X, Check, Eye, Play, Plus, ChevronRight, FolderClosed, Trash, Move,
  Music, Film, Scissors, Image as ImageIcon, Calendar, Clock, RefreshCw, Info, HelpCircle, Edit2
} from "lucide-react";
import { MediaItem, Playlist, getSetting, saveSetting } from "../services/db";
import { generateThumbnail } from "../services/thumbnail";
import { formatBytes } from "./Dashboard";
import MediaEditor from "./MediaEditor";

interface MediaExplorerProps {
  mediaItems: MediaItem[];
  playlists: Playlist[];
  onPlayMedia: (item: MediaItem) => void;
  onSaveMediaItem: (item: MediaItem) => Promise<void>;
  onDeleteMediaItem: (id: string) => Promise<void>;
  onCreatePlaylist: (name: string) => Promise<void>;
  onAddToPlaylist: (mediaId: string, playlistId: string) => Promise<void>;
  onRemoveFromPlaylist: (mediaId: string, playlistId: string) => Promise<void>;
  activeFilter: string;
  setActiveFilter: (filter: string) => void;
  accentClass: string;
  accentColor: string;
}

export default function MediaExplorer({
  mediaItems,
  playlists,
  onPlayMedia,
  onSaveMediaItem,
  onDeleteMediaItem,
  onCreatePlaylist,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  activeFilter,
  setActiveFilter,
  accentClass,
  accentColor,
}: MediaExplorerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedFolder, setSelectedFolder] = useState<string>("/"); // Virtual Folder navigation ('/' represents root)
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");
  const [dragOverActive, setDragOverActive] = useState(false);

  // Custom Categories list
  const [customCategories, setCustomCategories] = useState<string[]>(["Photos", "Videos", "Audio", "Documents"]);

  // Advanced Filtering Drawer state
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filterTypes, setFilterTypes] = useState<string[]>([]); // "video", "audio", "image", "document", "other"
  const [filterCategory, setFilterCategory] = useState<string>(""); // specific chosen category
  const [filterSelectedTags, setFilterSelectedTags] = useState<string[]>([]); // active browse tags
  const [filterTagMode, setFilterTagMode] = useState<"any" | "all">("any");
  const [filterStartDate, setFilterStartDate] = useState<string>("");
  const [filterEndDate, setFilterEndDate] = useState<string>("");
  const [filterMinDuration, setFilterMinDuration] = useState<string>("");
  const [filterMaxDuration, setFilterMaxDuration] = useState<string>("");
  const [filterMinResolutionWidth, setFilterMinResolutionWidth] = useState<string>("");
  const [filterMinResolutionHeight, setFilterMinResolutionHeight] = useState<string>("");
  const [filterResolutionPreset, setFilterResolutionPreset] = useState<string>("all"); // "all", "4K", "1085p", "720p", "vertical"

  // Starred Favourites
  const starredItems = useMemo(() => mediaItems.filter(item => item.favourite), [mediaItems]);

  // Detail Modal State
  const [activeDetailItem, setActiveDetailItem] = useState<MediaItem | null>(null);
  const [newTagInput, setNewTagInput] = useState("");
  const [showPlaylistSelect, setShowPlaylistSelect] = useState(false);
  const [showMoveFolderSelect, setShowMoveFolderSelect] = useState(false);
  const [showCreateFolderDialog, setShowCreateFolderDialog] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [bulkDeleteStage, setBulkDeleteStage] = useState<"idle" | "confirm">("idle");
  const [singleDeleteStage, setSingleDeleteStage] = useState<"idle" | "confirm">("idle");

  // Name Renaming States
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingNameText, setEditingNameText] = useState("");

  useEffect(() => {
    setSingleDeleteStage("idle");
    if (activeDetailItem) {
      setEditingNameText(activeDetailItem.name);
      setIsEditingName(false);
    } else {
      setEditingNameText("");
      setIsEditingName(false);
    }
  }, [activeDetailItem]);

  // Editor Modal triggering state
  const [editorMediaItem, setEditorMediaItem] = useState<MediaItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load custom defined categories on mount
  useEffect(() => {
    async function loadCategories() {
      const saved = await getSetting<string[]>("customCategories", []);
      if (saved && saved.length > 0) {
        setCustomCategories(saved);
      }
    }
    loadCategories();
  }, [mediaItems]);

  const handleCreateCategory = async (newCatName: string) => {
    const clean = newCatName.trim();
    if (!clean) return;
    const normalized = clean.charAt(0).toUpperCase() + clean.slice(1);
    if (!customCategories.includes(normalized)) {
      const updated = [...customCategories, normalized];
      setCustomCategories(updated);
      await saveSetting("customCategories", updated);
    }
  };

  // Compute all folders existing dynamically across items
  const folderList = useMemo(() => {
    const paths = new Set<string>();
    paths.add("/"); // Always have root
    mediaItems.forEach(item => {
      if (item.folderPath && item.folderPath !== "/") {
        paths.add(item.folderPath);
        // Also split nested folders if any
        const parts = item.folderPath.split("/").filter(Boolean);
        let cur = "";
        parts.forEach(part => {
          cur += "/" + part;
          paths.add(cur);
        });
      }
    });
    return Array.from(paths).sort();
  }, [mediaItems]);

  // Compute all existing categories organically + user preferences
  const allCategories = useMemo(() => {
    const defaults = ["Photos", "Videos", "Audio", "Documents", "Other"];
    const foundSet = new Set<string>();
    
    // Add user preference categories
    customCategories.forEach(c => foundSet.add(c));
    // Add defaults
    defaults.forEach(d => foundSet.add(d));
    // Add any category directly marked on items already
    mediaItems.forEach(item => {
      if (item.category) foundSet.add(item.category);
    });

    return Array.from(foundSet);
  }, [mediaItems, customCategories]);

  // Compute all organic custom tags present across all library media files
  const allLibraryTags = useMemo(() => {
    const tagsSet = new Set<string>();
    mediaItems.forEach(item => {
      if (item.tags && Array.isArray(item.tags)) {
        item.tags.forEach(t => {
          if (t && t.trim()) tagsSet.add(t.trim());
        });
      }
    });
    return Array.from(tagsSet).sort();
  }, [mediaItems]);

  // Handle local file uploads
  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsLoading(true);
    setUploadProgress(`Processing ${files.length} custom media uploads...`);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress(`Generating metadata & preview for "${file.name}"...`);

      try {
        // Extract dimensions, duration or canvas-rendered thumbnails
        const meta = await generateThumbnail(file);

        // Map automatic default categories based on media type
        let guessedCategory = "Other";
        const mimeType = (file.type || "").toLowerCase();
        if (mimeType.startsWith("image/")) {
          guessedCategory = "Photos";
        } else if (mimeType.startsWith("video/")) {
          guessedCategory = "Videos";
        } else if (mimeType.startsWith("audio/")) {
          guessedCategory = "Audio";
        } else if (
          mimeType.includes("pdf") ||
          mimeType.includes("text") ||
          mimeType.includes("document") ||
          mimeType.includes("sheet") ||
          mimeType.includes("presentation") ||
          file.name.endsWith(".doc") ||
          file.name.endsWith(".docx") ||
          file.name.endsWith(".xls") ||
          file.name.endsWith(".xlsx") ||
          file.name.endsWith(".pdf") ||
          file.name.endsWith(".txt")
        ) {
          guessedCategory = "Documents";
        }

        const newItem: MediaItem = {
          id: `local-media-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          blob: file,
          addedAt: new Date().toISOString(),
          favourite: false,
          tags: [],
          playlistIds: [],
          duration: meta.duration,
          resolution: meta.resolution,       // Extracted resolution
          category: guessedCategory,          // Automatically assigned category
          thumbnail: meta.thumbnail,
          folderPath: selectedFolder // Put into current virtual folder
        };

        await onSaveMediaItem(newItem);
      } catch (err) {
        console.error("Failed to process file upload:", err);
      }
    }
    
    setIsLoading(false);
    setUploadProgress("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Drag over target styles
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverActive(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverActive(false);
    if (e.dataTransfer.files) {
      await handleFileUpload(e.dataTransfer.files);
    }
  };

  // ADVANCED Filter & Combine Search items logic
  const filteredItems = useMemo(() => {
    return mediaItems.filter((item) => {
      // 1. Filter by sidebar categories selection (activeFilter)
      const matchesMainFilter = (() => {
        if (activeFilter === "all") return true;
        if (activeFilter === "video") return item.type.toLowerCase().startsWith("video/");
        if (activeFilter === "audio") return item.type.toLowerCase().startsWith("audio/");
        if (activeFilter === "image") return item.type.toLowerCase().startsWith("image/");
        if (activeFilter === "favourites") return item.favourite;
        if (activeFilter === "recent") return !!item.lastPlayedAt;
        if (activeFilter === "document") {
          return item.type.toLowerCase().includes("pdf") ||
                 item.type.toLowerCase().includes("text") ||
                 item.type.toLowerCase().includes("document") ||
                 item.type.toLowerCase().includes("sheet") ||
                 item.type.toLowerCase().includes("presentation");
        }
        if (activeFilter === "other") {
          const lower = item.type.toLowerCase();
          return !lower.startsWith("video/") && 
                 !lower.startsWith("audio/") && 
                 !lower.startsWith("image/") &&
                 !lower.includes("pdf") &&
                 !lower.includes("text") &&
                 !lower.includes("document");
        }
        return true;
      })();

      if (!matchesMainFilter) return false;

      // 2. Filter by search input (names, tags or category)
      const matchesSearch = !searchQuery.trim() || 
                            item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            item.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase())) ||
                            (item.category && item.category.toLowerCase().includes(searchQuery.toLowerCase()));

      if (!matchesSearch) return false;

      // 3. Filter by virtual folder directory
      const matchesFolder = selectedFolder === "/" 
        ? (item.folderPath === "/" || !item.folderPath)
        : item.folderPath === selectedFolder;

      if (!matchesFolder) return false;

      // 4. Advanced: File Type (Checkboxes)
      if (filterTypes.length > 0) {
        const itemTypeGroup = (() => {
          const lower = item.type.toLowerCase();
          if (lower.startsWith("image/")) return "image";
          if (lower.startsWith("video/")) return "video";
          if (lower.startsWith("audio/")) return "audio";
          if (
            lower.includes("pdf") || lower.includes("text") || 
            lower.includes("document") || lower.includes("sheet") || 
            lower.includes("presentation")
          ) return "document";
          return "other";
        })();
        if (!filterTypes.includes(itemTypeGroup)) return false;
      }

      // 5. Advanced: Category selector
      if (filterCategory) {
        // Handle fallback assign default other
        const itemCategory = item.category || "Other";
        if (itemCategory !== filterCategory) return false;
      }

      // 6. Advanced: Tag cloud (Multi-select)
      if (filterSelectedTags.length > 0) {
        if (filterTagMode === "all") {
          const hasAll = filterSelectedTags.every(t => item.tags && item.tags.includes(t));
          if (!hasAll) return false;
        } else {
          const hasAny = filterSelectedTags.some(t => item.tags && item.tags.includes(t));
          if (!hasAny) return false;
        }
      }

      // 7. Advanced: Date Range
      if (filterStartDate) {
        const itemTime = new Date(item.addedAt).getTime();
        const startTime = new Date(filterStartDate).getTime();
        if (itemTime < startTime) return false;
      }
      if (filterEndDate) {
        const itemTime = new Date(item.addedAt).getTime();
        const endTime = new Date(filterEndDate).getTime() + 24 * 60 * 60 * 1000; // End of selection day logic
        if (itemTime > endTime) return false;
      }

      // 8. Advanced: Media Duration range (videos and audio strings)
      if (filterMinDuration) {
        const minVal = parseFloat(filterMinDuration);
        if (item.duration === undefined || item.duration < minVal) return false;
      }
      if (filterMaxDuration) {
        const maxVal = parseFloat(filterMaxDuration);
        if (item.duration === undefined || item.duration > maxVal) return false;
      }

      // 9. Advanced: Image or Video Resolution ranges
      if (filterMinResolutionWidth || filterMinResolutionHeight || filterResolutionPreset !== "all") {
        if (!item.resolution) {
          return false; // Exclude non-visual material with no parsed dimensions
        }
        
        const [w, h] = item.resolution.split("x").map(Number);
        if (filterMinResolutionWidth && w < Number(filterMinResolutionWidth)) return false;
        if (filterMinResolutionHeight && h < Number(filterMinResolutionHeight)) return false;

        if (filterResolutionPreset !== "all") {
          const maxDim = Math.max(w, h);
          if (filterResolutionPreset === "4K" && maxDim < 3840) return false;
          if (filterResolutionPreset === "1080p" && maxDim < 1920) return false;
          if (filterResolutionPreset === "720p" && maxDim < 1280) return false;
          if (filterResolutionPreset === "vertical" && w >= h) return false; // Portrait screen shape
        }
      }

      return true;
    });
  }, [
    mediaItems, activeFilter, searchQuery, selectedFolder,
    filterTypes, filterCategory, filterSelectedTags, filterTagMode,
    filterStartDate, filterEndDate, filterMinDuration, filterMaxDuration,
    filterMinResolutionWidth, filterMinResolutionHeight, filterResolutionPreset
  ]);

  const resetAdvancedFilters = () => {
    setFilterTypes([]);
    setFilterCategory("");
    setFilterSelectedTags([]);
    setFilterTagMode("any");
    setFilterStartDate("");
    setFilterEndDate("");
    setFilterMinDuration("");
    setFilterMaxDuration("");
    setFilterMinResolutionWidth("");
    setFilterMinResolutionHeight("");
    setFilterResolutionPreset("all");
  };

  // Bulk Selection Operations
  const toggleSelectItem = (id: string) => {
    setSelectedItems(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedItems.length === filteredItems.length) {
      setSelectedItems([]);
    } else {
      setSelectedItems(filteredItems.map(item => item.id));
    }
  };

  const handleBulkDelete = async () => {
    for (const id of selectedItems) {
      await onDeleteMediaItem(id);
    }
    setSelectedItems([]);
    setBulkDeleteStage("idle");
  };

  const handleBulkStar = async (star: boolean) => {
    for (const id of selectedItems) {
      const item = mediaItems.find(m => m.id === id);
      if (item) {
        await onSaveMediaItem({ ...item, favourite: star });
      }
    }
    setSelectedItems([]);
  };

  // Folder Operations
  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const cleanFolder = selectedFolder === "/" ? `/${newFolderName.trim()}` : `${selectedFolder}/${newFolderName.trim()}`;
    setSelectedFolder(cleanFolder);
    setNewFolderName("");
    setShowCreateFolderDialog(false);
  };

  const handleMoveFileToFolder = async (mediaId: string, folderPath: string) => {
    const item = mediaItems.find(m => m.id === mediaId);
    if (item) {
      await onSaveMediaItem({ ...item, folderPath });
      // update active detail item if opened
      if (activeDetailItem?.id === mediaId) {
        setActiveDetailItem(prev => prev ? { ...prev, folderPath } : null);
      }
    }
  };

  // Individual item Tag editing
  const handleAddNewTag = async () => {
    if (!newTagInput.trim() || !activeDetailItem) return;
    const cleanTag = newTagInput.trim().toLowerCase();
    const tagsArray = activeDetailItem.tags || [];
    if (!tagsArray.includes(cleanTag)) {
      const updatedItem = {
        ...activeDetailItem,
        tags: [...tagsArray, cleanTag]
      };
      await onSaveMediaItem(updatedItem);
      setActiveDetailItem(updatedItem);
    }
    setNewTagInput("");
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!activeDetailItem) return;
    const tagsArray = activeDetailItem.tags || [];
    const updatedItem = {
      ...activeDetailItem,
      tags: tagsArray.filter(t => t !== tagToRemove)
    };
    await onSaveMediaItem(updatedItem);
    setActiveDetailItem(updatedItem);
  };

  // Play and increment metrics
  const triggerPlayMedia = (item: MediaItem) => {
    onPlayMedia(item);
    // Mark as played
    onSaveMediaItem({
      ...item,
      lastPlayedAt: new Date().toISOString()
    });
  };

  // Helper download standard Blob locally
  const triggerDownload = (item: MediaItem) => {
    const url = URL.createObjectURL(item.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = item.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Subfolder computation
  const currentSubfolders = useMemo(() => {
    const parent = selectedFolder;
    const subs = new Set<string>();
    folderList.forEach(folder => {
      if (folder === parent) return;
      if (folder.startsWith(parent === "/" ? "/" : parent + "/")) {
        // Take just the next segment
        const relative = parent === "/" ? folder : folder.substring(parent.length);
        const parts = relative.split("/").filter(Boolean);
        if (parts.length > 0) {
          subs.add(parent === "/" ? "/" + parts[0] : parent + "/" + parts[0]);
        }
      }
    });
    return Array.from(subs);
  }, [folderList, selectedFolder]);

  // Folder Breadcrumbs
  const breadcrumbs = useMemo(() => {
    if (selectedFolder === "/") return ["/"];
    return ["/", ...selectedFolder.split("/").filter(Boolean)];
  }, [selectedFolder]);

  const navigateToBreadcrumb = (index: number) => {
    if (index === 0) {
      setSelectedFolder("/");
    } else {
      const pathParts = selectedFolder.split("/").filter(Boolean).slice(0, index);
      setSelectedFolder("/" + pathParts.join("/"));
    }
  };

  return (
    <div 
      className="space-y-6 relative min-h-[60vh]" id="explorer-root"
      onDragOver={handleDragOver}
    >
      {/* Upload Drag Target Overlay */}
      {dragOverActive && (
        <div 
          className="absolute inset-0 z-50 rounded-3xl border-3 border-dashed border-indigo-500 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center"
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          id="global-drag-overlay"
        >
          <div className="p-4 bg-indigo-500/10 rounded-full text-indigo-400 animate-bounce mb-4">
            <FolderPlus className="w-16 h-16" />
          </div>
          <h3 className="text-xl font-bold text-white">Drop files anywhere to import!</h3>
          <p className="text-slate-400 text-sm max-w-sm mt-1">
            Releasing files here instantly saves video, song, and document streams securely to your IndexedDB sandbox.
          </p>
        </div>
      )}

      {/* Upload Progress Loader */}
      {isLoading && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-2xl flex items-center gap-4 max-w-xs transition-all pointer-events-none" id="uploader-toast">
          <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping" />
          <div className="min-w-0">
            <span className="text-xs font-semibold text-slate-200 block truncate">Importing Material</span>
            <span className="text-[10px] font-mono text-slate-400 block truncate mt-0.5">{uploadProgress}</span>
          </div>
        </div>
      )}

      {/* Primary Control bar */}
      <div className="space-y-3">
        {/* Explorer Controls & Search Block */}
        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-slate-900/25 p-4 rounded-2xl border border-slate-800/50" id="explorer-header">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search filenames, tags, or categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-850 rounded-xl py-2 pl-10 pr-10 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              id="explorer-search-input"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-2.5 p-1 rounded-full text-slate-500 hover:bg-slate-800 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3" id="explorer-toolbar">
            {/* Layout togglers */}
            <div className="flex items-center bg-slate-900/60 border border-slate-805/80 p-1 rounded-xl">
              <button
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === "grid" 
                    ? "bg-slate-800 text-indigo-400 shadow" 
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="Grid View"
                id="view-grid-toggle"
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === "list" 
                    ? "bg-slate-800 text-indigo-400 shadow" 
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="List View"
                id="view-list-toggle"
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={() => {
                if (fileInputRef.current) fileInputRef.current.click();
              }}
              className={`cursor-pointer flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold shadow hover:scale-[1.01] transition-all bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-750`}
              id="bar-upload-trigger-btn"
            >
              <FolderPlus className="w-4 h-4 text-indigo-400" />
              Upload here
            </button>
            <input
              type="file"
              multiple
              ref={fileInputRef}
              onChange={(e) => handleFileUpload(e.target.files)}
              className="hidden"
              id="library-hidden-uploader"
            />
          </div>
        </div>

        {/* Toggle Advanced Filters Switch */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 text-xs font-mono text-slate-400 px-1 pt-1">
          <button
            type="button"
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className="flex items-center justify-center sm:justify-start gap-1.5 hover:text-slate-200 cursor-pointer font-semibold py-1.5 px-3 rounded-lg border border-slate-800 bg-slate-900/40"
            id="toggle-advanced-filters-btn"
          >
            <Filter className="w-3.5 h-3.5 text-indigo-400" />
            {showAdvancedFilters ? "Hide Advanced Search Filters" : "Show Advanced Search Filters"}
            {(filterTypes.length > 0 || filterCategory || filterSelectedTags.length > 0 || filterStartDate || filterEndDate || filterMinDuration || filterMaxDuration || filterMinResolutionWidth || filterMinResolutionHeight || filterResolutionPreset !== "all") && (
              <span className="w-2 h-2 rounded-full bg-indigo-500 animate-ping" />
            )}
          </button>
          
          {(filterTypes.length > 0 || filterCategory || filterSelectedTags.length > 0 || filterStartDate || filterEndDate || filterMinDuration || filterMaxDuration || filterMinResolutionWidth || filterMinResolutionHeight || filterResolutionPreset !== "all") && (
            <button 
              onClick={resetAdvancedFilters}
              className="text-center sm:text-right text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer flex items-center justify-center gap-1.5"
              id="reset-all-filters-quick"
            >
              <RefreshCw className="w-3 h-3" />
              Reset All Filters
            </button>
          )}
        </div>

        {/* Collapsible Advanced Filters Drawer */}
        {showAdvancedFilters && (
          <div 
            className="p-5 bg-slate-905 border border-slate-800 rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in text-xs text-slate-400 bg-[#090d16]"
            id="advanced-filters-panel"
          >
            {/* Column 1: Groups */}
            <div className="space-y-3">
              <span className="text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase block">MEDIA GROUP TYPES</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: "image", label: "Photos" },
                  { key: "video", label: "Videos" },
                  { key: "audio", label: "Audio" },
                  { key: "document", label: "Documents" },
                  { key: "other", label: "Other" }
                ].map(type => {
                  const isSelected = filterTypes.includes(type.key);
                  return (
                    <button
                      key={type.key}
                      onClick={() => {
                        setFilterTypes(prev =>
                          prev.includes(type.key) ? prev.filter(t => t !== type.key) : [...prev, type.key]
                        );
                      }}
                      className={`p-2 rounded-lg text-left border text-[11px] font-semibold transition-colors truncate ${
                        isSelected 
                          ? "bg-indigo-500/10 border-indigo-400 text-indigo-300" 
                          : "bg-slate-950/20 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                      id={`filter-type-${type.key}`}
                    >
                      {type.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column 2: Date Added Range Filters */}
            <div className="space-y-3">
              <span className="text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase block">DATE INDEXED LIMITS</span>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-12 text-[10px] text-slate-500">START:</span>
                  <input
                    type="date"
                    value={filterStartDate}
                    onChange={(e) => setFilterStartDate(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-300 focus:outline-none focus:border-indigo-500 flex-1 font-mono text-xs"
                    id="filter-start-date"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-12 text-[10px] text-slate-500">END:</span>
                  <input
                    type="date"
                    value={filterEndDate}
                    onChange={(e) => setFilterEndDate(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-300 focus:outline-none focus:border-indigo-500 flex-1 font-mono text-xs"
                    id="filter-end-date"
                  />
                </div>
                
                {/* Pre-packaged helpers */}
                <div className="flex gap-1.5 pt-1 justify-end">
                  <button
                    onClick={() => {
                      const today = new Date().toISOString().split("T")[0];
                      setFilterStartDate(today);
                      setFilterEndDate(today);
                    }}
                    className="bg-slate-800 text-[10px] font-semibold hover:bg-slate-700 text-slate-300 py-0.5 px-2 rounded-md"
                  >
                    Today
                  </button>
                  <button
                    onClick={() => {
                      const prev = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
                      setFilterStartDate(prev);
                      setFilterEndDate("");
                    }}
                    className="bg-slate-800 text-[10px] font-semibold hover:bg-slate-700 text-slate-300 py-0.5 px-2 rounded-md"
                  >
                    Last 7D
                  </button>
                  <button
                    onClick={() => {
                      setFilterStartDate("");
                      setFilterEndDate("");
                    }}
                    className="bg-slate-800 text-[10px] font-semibold hover:bg-slate-700 text-slate-300 py-0.5 px-2 rounded-md"
                  >
                    Clear Dates
                  </button>
                </div>
              </div>
            </div>

            {/* Column 3: Duration & Resolution specifics */}
            <div className="space-y-3">
              <span className="text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase block">VIDEO/AUDIO DURATION & IMAGE RESOLUTION</span>
              
              {/* Duration limits */}
              <div className="space-y-1">
                <label className="text-[10px] text-slate-500 block">Duration Brackets (secs):</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    placeholder="Min (e.g. 5)"
                    value={filterMinDuration}
                    onChange={(e) => setFilterMinDuration(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-1 text-center w-1/2 font-mono text-[11px]"
                    id="filter-min-duration"
                  />
                  <input
                    type="number"
                    placeholder="Max (e.g. 180)"
                    value={filterMaxDuration}
                    onChange={(e) => setFilterMaxDuration(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-1 text-center w-1/2 font-mono text-[11px]"
                    id="filter-max-duration"
                  />
                </div>
              </div>

              {/* Resolution limits / Presets */}
              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-500 block">Resolution Class Presets:</label>
                <select
                  value={filterResolutionPreset}
                  onChange={(e) => setFilterResolutionPreset(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-slate-300 focus:outline-none focus:border-indigo-500 w-full font-mono text-[11px]"
                  id="filter-resolution-select"
                >
                  <option value="all">Any Resolution Dimension</option>
                  <option value="4K">4K UHD High (at least 3840px)</option>
                  <option value="1080p">Full HD (at least 1920px)</option>
                  <option value="720p">HD Wide (at least 1280px)</option>
                  <option value="vertical">Portrait / Vertical Aspect</option>
                </select>
                
                <div className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="number"
                    placeholder="Min Width px"
                    value={filterMinResolutionWidth}
                    onChange={(e) => setFilterMinResolutionWidth(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-1 text-center w-1/2 font-mono text-[10px]"
                    id="filter-min-width-px"
                  />
                  <input
                    type="number"
                    placeholder="Min Height px"
                    value={filterMinResolutionHeight}
                    onChange={(e) => setFilterMinResolutionHeight(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-1 text-center w-1/2 font-mono text-[10px]"
                    id="filter-min-height-px"
                  />
                </div>
              </div>
            </div>
            
          </div>
        )}
      </div>

      {/* Directory Folder Navigation Trail */}
      <div className="bg-slate-900/10 border border-slate-850/40 p-4 rounded-2xl space-y-4" id="explorer-folders-system">
        <div className="flex flex-wrap items-center gap-1 text-slate-400 text-xs font-medium" id="explorer-breadcrumbs">
          <FolderOpen className="w-4 h-4 text-indigo-400 mr-1" />
          {breadcrumbs.map((crumb, i) => (
            <React.Fragment key={i}>
              {i > 0 && <ChevronRight className="w-3 h-3 text-slate-600 shrink-0" />}
              <button
                onClick={() => navigateToBreadcrumb(i)}
                className={`py-1 px-2 rounded-md transition-all cursor-pointer ${
                  i === breadcrumbs.length - 1
                    ? "font-semibold text-slate-200 bg-slate-800/60 shadow-sm"
                    : "hover:bg-slate-805 hover:text-slate-205"
                }`}
                id={`folder-breadcrumb-${i}`}
              >
                {crumb === "/" ? "Home" : crumb}
              </button>
            </React.Fragment>
          ))}

          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setShowCreateFolderDialog(true)}
              className="flex items-center gap-1.25 px-2.5 py-1 rounded-lg border border-slate-800 hover:border-slate-750 bg-slate-900/40 text-[11px] font-mono text-slate-300 hover:text-white"
              id="create-virtual-folder-btn"
            >
              <Plus className="w-3 h-3 text-indigo-400" />
              New Folder
            </button>
          </div>
        </div>

        {/* Dialog for Creating Virtual Folder */}
        {showCreateFolderDialog && (
          <form 
            onSubmit={handleCreateFolder}
            className="flex items-center gap-3 p-3 bg-slate-900/80 border border-slate-800 rounded-xl"
            id="create-folder-form"
          >
            <FolderClosed className="w-4 h-4 text-indigo-400 shrink-0" />
            <input
              type="text"
              placeholder="Enter folder path name..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 flex-1"
              id="folder-name-input"
              autoFocus
            />
            <button
              type="submit"
              className={`px-3 py-1 rounded-lg text-xs font-semibold text-white ${accentClass}`}
              id="confirm-create-folder"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setNewFolderName("");
                setShowCreateFolderDialog(false);
              }}
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-800"
              id="cancel-create-folder"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      {/* Bulk Selection Strip */}
      {selectedItems.length > 0 && (
        <div className="flex items-center justify-between p-3.5 bg-indigo-500/10 border-2 border-indigo-500/30 rounded-2xl" id="bulk-actions-shelf">
          <span className="text-xs font-semibold text-indigo-300 flex items-center gap-2 font-mono">
            <Check className="w-4 h-4 text-indigo-400 animate-pulse" />
            {selectedItems.length} SELECTIONS
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleBulkStar(true)}
              className="p-2 bg-slate-905 border border-slate-800 hover:border-slate-700 rounded-lg text-amber-400 hover:text-amber-300 transition-all cursor-pointer"
              title="Add all to Favorites"
              id="bulk-star-btn"
            >
              <Star className="w-4 h-4 fill-current" />
            </button>
            <button
              onClick={() => handleBulkStar(false)}
              className="p-2 bg-slate-905 border border-slate-800 hover:border-slate-700 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              title="Remove favorites"
              id="bulk-unstar-btn"
            >
              <Star className="w-4 h-4" />
            </button>
            {bulkDeleteStage === "confirm" ? (
              <div className="flex items-center gap-1.5 bg-rose-950/20 border border-rose-500/30 px-2.5 py-1 rounded-lg animate-fade-in">
                <span className="text-[10px] text-rose-300 font-bold">Delete {selectedItems.length} items?</span>
                <button
                  onClick={handleBulkDelete}
                  className="px-1.5 py-0.5 bg-rose-700 hover:bg-rose-600 text-white rounded text-[10px] font-bold cursor-pointer"
                  id="confirm-bulk-delete"
                >
                  Yes
                </button>
                <button
                  onClick={() => setBulkDeleteStage("idle")}
                  className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] font-bold cursor-pointer"
                  id="cancel-bulk-delete"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                onClick={() => setBulkDeleteStage("confirm")}
                className="p-2 bg-slate-905 border border-slate-800 hover:border-slate-750 rounded-lg text-rose-450 hover:text-rose-400 cursor-pointer"
                title="Bulk Delete"
                id="bulk-delete-btn"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button 
              onClick={() => setSelectedItems([])}
              className="text-xs text-slate-400 hover:text-slate-200 px-2 font-semibold cursor-pointer"
              id="bulk-cancel"
            >
              Deselect All
            </button>
          </div>
        </div>
      )}

      {/* Main split grid: Side Category + tag Browser, Right results */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6" id="explorer-main-split">
        
        {/* Left column: Browing Side widgets */}
        <div className="md:col-span-1 space-y-6" id="items-side-browser-pane">
          
          {/* 1. Category browsing cloud */}
          <div className="bg-slate-900/10 border border-slate-800/40 p-4 rounded-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-850 pb-2">
              <span className="text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                Categories
              </span>
              <button
                onClick={() => {
                  const name = window.prompt("Define a new custom category name (e.g. Work, Vacation, Archive):");
                  if (name && name.trim()) handleCreateCategory(name);
                }}
                className="text-[10px] text-indigo-400 hover:text-indigo-350 font-bold"
                id="sidebar-new-category-btn"
              >
                + Define
              </button>
            </div>
            
            <div className="space-y-1">
              <button
                onClick={() => {
                  setFilterCategory("");
                }}
                className={`w-full text-left py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors border ${
                  !filterCategory 
                    ? "bg-indigo-500/10 text-indigo-300 border-indigo-500/20" 
                    : "border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
                id="category-pill-all"
              >
                <span>All Materials</span>
                <span className="bg-slate-950 text-[10px] text-slate-500 font-mono px-1.5 py-0.2 rounded-full font-bold">
                  {mediaItems.length}
                </span>
              </button>
              
              {allCategories.map(cat => {
                const count = mediaItems.filter(item => {
                  const itemCat = item.category || "Other";
                  return itemCat === cat;
                }).length;

                return (
                  <button
                    key={cat}
                    onClick={() => {
                      setFilterCategory(cat);
                    }}
                    className={`w-full text-left py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-between transition-all border ${
                      filterCategory === cat 
                        ? "bg-indigo-500/10 text-indigo-300 border-indigo-500/20 font-bold" 
                        : "border-transparent text-slate-400 hover:bg-slate-900/50 hover:text-slate-200"
                    }`}
                    id={`category-pill-${cat}`}
                  >
                    <span className="truncate">{cat}</span>
                    <span className="bg-slate-950 text-[10px] text-slate-500 font-mono px-1.5 py-0.2 rounded-full font-bold shrink-0 ml-1">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Tag browser cloud */}
          <div className="bg-slate-900/10 border border-slate-800/40 p-4 rounded-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-850 pb-2">
              <span className="text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-indigo-400" />
                Tag Index Cloud
              </span>
              {filterSelectedTags.length > 0 && (
                <button
                  onClick={() => setFilterSelectedTags([])}
                  className="text-[9px] text-indigo-400 hover:text-indigo-300 font-semibold"
                >
                  Clear Selection
                </button>
              )}
            </div>

            {filterSelectedTags.length > 0 && (
              <div className="bg-slate-950/40 p-2.5 border border-slate-850 rounded-xl space-y-2">
                <div className="flex justify-between items-center text-[10px] text-slate-500">
                  <span>TAG FILTER MODE</span>
                  <div className="flex gap-1 bg-slate-900 p-0.5 rounded border border-slate-800">
                    <button
                      onClick={() => setFilterTagMode("any")}
                      className={`px-1 rounded text-[9px] ${filterTagMode === "any" ? "bg-indigo-500 text-white font-bold" : ""}`}
                    >
                      ANY
                    </button>
                    <button
                      onClick={() => setFilterTagMode("all")}
                      className={`px-1 rounded text-[9px] ${filterTagMode === "all" ? "bg-indigo-500 text-white font-bold" : ""}`}
                    >
                      ALL
                    </button>
                  </div>
                </div>
              </div>
            )}

            {allLibraryTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {allLibraryTags.map(tag => {
                  const isSelected = filterSelectedTags.includes(tag);
                  const count = mediaItems.filter(item => item.tags && item.tags.includes(tag)).length;
                  return (
                    <button
                      key={tag}
                      onClick={() => {
                        setFilterSelectedTags(prev => 
                          prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
                        );
                      }}
                      className={`flex items-center gap-1.5 text-[11px] font-mono py-1 px-2.5 rounded-full select-none capitalize transition-all border ${
                        isSelected 
                          ? "bg-indigo-500/10 border-indigo-400/40 text-indigo-300 font-bold" 
                          : "bg-slate-950/20 border-slate-850 hover:border-slate-800 text-slate-400"
                      }`}
                      id={`tag-cloud-pill-${tag}`}
                    >
                      <span>#{tag}</span>
                      <span className="text-[9px] text-slate-600 font-bold">({count})</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[10px] text-slate-650 leading-relaxed">No tags found. Put tags like <b className="text-slate-400">#vacation</b> or <b className="text-slate-400">#work</b> on items in properties page.</p>
            )}
          </div>

        </div>

        {/* Right column: Media display lists */}
        <div className="md:col-span-3 space-y-6" id="items-content-workspace">
          
          {/* Subfolder list if folder holds any */}
          {currentSubfolders.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" id="subfolders-list">
              {currentSubfolders.map((folderPath) => {
                const name = folderPath.substring(folderPath.lastIndexOf("/") + 1);
                return (
                  <button
                    key={folderPath}
                    onClick={() => setSelectedFolder(folderPath)}
                    className="group flex items-center gap-2.5 p-3 rounded-xl border border-slate-800 bg-slate-900/10 hover:bg-slate-900/40 text-slate-350 text-xs text-left font-medium transition-all cursor-pointer"
                    id={`subfolder-link-${name}`}
                  >
                    <FolderClosed className="w-4 h-4 text-indigo-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                    <span className="truncate flex-1">{name}</span>
                    <ChevronRight className="w-3 h-3 text-slate-600 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Results grid or list */}
          {filteredItems.length > 0 ? (
            viewMode === "grid" ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" id="explorer-grid">
                <div className="col-span-full flex items-center justify-between px-1 text-[10px] text-slate-500 font-mono">
                  <span>SHOWING {filteredItems.length} RESULT MATERIALS IN WORKSPACE</span>
                  <button 
                    onClick={toggleSelectAll} 
                    className="hover:text-slate-350 flex items-center gap-1 font-bold"
                    id="select-all-grid-btn"
                  >
                    {selectedItems.length === filteredItems.length ? "Deselect All" : "Select All Search"}
                  </button>
                </div>

                {filteredItems.map((item) => {
                  const isSelected = selectedItems.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-slate-905/10 shadow transition-all duration-300 ${
                        isSelected 
                          ? "border-indigo-500 bg-indigo-500/[0.03] ring-1 ring-indigo-500" 
                          : "border-slate-850 hover:border-slate-700 hover:bg-slate-900/15"
                      }`}
                      id={`item-grid-card-${item.id}`}
                    >
                      {/* Select Checkbox & Floating Controls */}
                      <div className="absolute top-2.5 left-2.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectItem(item.id);
                          }}
                          className={`p-1.5 rounded-lg border backdrop-blur-md transition-all cursor-pointer ${
                            isSelected 
                              ? "bg-indigo-500 border-indigo-400 text-white" 
                              : "bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white"
                          }`}
                          id={`check-grid-btn-${item.id}`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="absolute top-2.5 right-2.5 z-10 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        {/* Favorite slider */}
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await onSaveMediaItem({ ...item, favourite: !item.favourite });
                          }}
                          className={`p-1.5 rounded-lg border backdrop-blur-md transition-all cursor-pointer ${
                            item.favourite 
                              ? "bg-amber-500/20 border-amber-500/40 text-amber-400" 
                              : "bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white"
                          }`}
                          id={`star-grid-btn-${item.id}`}
                        >
                          <Star className={`w-3.5 h-3.5 ${item.favourite ? "fill-current" : ""}`} />
                        </button>

                        {/* Editor Launcher */}
                        {(item.type.startsWith("image/") || item.type.startsWith("audio/")) && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditorMediaItem(item);
                            }}
                            className="p-1.5 rounded-lg border bg-slate-955/80 border-slate-800 text-indigo-400 hover:text-white hover:bg-indigo-500/20 backdrop-blur-md cursor-pointer"
                            title="Interactive Editor"
                            id={`edit-grid-btn-${item.id}`}
                          >
                            <Scissors className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Detail Modal opener */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveDetailItem(item);
                          }}
                          className="p-1.5 rounded-lg border bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white backdrop-blur-md cursor-pointer"
                          title="Properties drawer"
                          id={`info-grid-btn-${item.id}`}
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Thumbnail Cover Visualizer */}
                      <div 
                        onClick={() => triggerPlayMedia(item)}
                        className="relative w-full aspect-square overflow-hidden cursor-pointer bg-slate-950 group-hover:scale-[1.01] transition-transform"
                        id={`thumb-grid-${item.id}`}
                      >
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail || undefined}
                            alt=""
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-650 font-mono gap-1.5">
                            {item.type.startsWith("audio/") ? <Music className="w-10 h-10 text-slate-700" /> : <Film className="w-10 h-10 text-slate-700" />}
                            <span className="text-[9px] uppercase tracking-wider">{item.type.split("/")[1] || "File"}</span>
                          </div>
                        )}

                        {/* Play Overlay Hover HUD */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <div className="p-3 bg-white/20 rounded-full backdrop-blur-sm text-white scale-90 group-hover:scale-100 transition-all border border-white/20">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </div>
                        </div>

                        {/* File Types & Duration indicator badge */}
                        {item.duration !== undefined && item.duration > 0 && (
                          <span className="absolute bottom-2 right-2 bg-slate-950/80 border border-slate-800 text-[10px] font-mono font-bold text-slate-200 py-0.5 px-1.5 rounded-md backdrop-blur-sm">
                            {Math.floor(item.duration / 60)}:
                            {String(Math.floor(item.duration % 60)).padStart(2, "0")}
                          </span>
                        )}


                      </div>

                      {/* Info Row block */}
                      <div className="p-3 space-y-1 bg-[#0b0f19] border-t border-slate-850/60">
                        <span className="text-xs font-semibold text-slate-250 block truncate" title={item.name}>
                          {item.name}
                        </span>
                        
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                          <span className="uppercase text-[9px] bg-slate-900 border border-slate-800 px-1 py-0.2 rounded truncate max-w-[50%] shrink-0 text-slate-400">
                            {item.category || "Other"}
                          </span>
                          <span>{formatBytes(item.size)}</span>
                        </div>

                        {/* Render tags row */}
                        {item.tags && item.tags.length > 0 && (
                          <div className="flex items-center gap-1 overflow-hidden truncate pt-1.5 border-t border-slate-850/30">
                            <Tag className="w-2.5 h-2.5 text-slate-600 shrink-0" />
                            {item.tags.slice(0, 2).map(t => (
                              <span key={t} className="bg-slate-800/80 text-slate-400 text-[8px] font-semibold font-mono py-0.2 px-1 rounded truncate">
                                {t}
                              </span>
                            ))}
                            {item.tags.length > 2 && <span className="text-[8px] text-slate-500">+{item.tags.length - 2}</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* List layout table presentation */
              <div className="bg-slate-905 border border-slate-850 rounded-2xl overflow-hidden" id="explorer-list-view">
                <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-[#0d1220] border-b border-slate-800 text-[10px] font-mono text-slate-500 font-bold">
                  <button 
                    onClick={toggleSelectAll} 
                    className="col-span-1 flex items-center gap-2 hover:text-slate-300 text-left"
                    id="select-all-list-btn"
                  >
                    <div className={`w-3.5 h-3.5 border rounded flex items-center justify-center ${selectedItems.length === filteredItems.length ? "bg-indigo-500 border-indigo-400 text-white" : "border-slate-800"}`}>
                      {selectedItems.length === filteredItems.length && <Check className="w-2.5 h-2.5" />}
                    </div>
                    ALL
                  </button>
                  <div className="col-span-4 md:col-span-6">FILENAME</div>
                  <div className="col-span-2">SIZE</div>
                  <div className="col-span-2 hidden md:block">CATEGORY</div>
                  <div className="col-span-2 text-right">ACTIONS</div>
                </div>

                <div className="divide-y divide-slate-850/60" id="explorer-list-body">
                  {filteredItems.map((item) => {
                    const isSelected = selectedItems.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        onClick={() => triggerPlayMedia(item)}
                        className={`grid grid-cols-12 gap-3 items-center px-4 py-3.5 hover:bg-slate-900/10 transition-all cursor-pointer ${
                          isSelected ? "bg-indigo-500/[0.02]" : ""
                        }`}
                        id={`item-list-row-${item.id}`}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectItem(item.id);
                          }}
                          className="col-span-1 flex items-center text-left"
                          id={`check-list-btn-${item.id}`}
                        >
                          <div className={`w-3.5 h-3.5 border rounded flex items-center justify-center ${isSelected ? "bg-indigo-500 border-indigo-400 text-white" : "border-slate-800"}`}>
                            {isSelected && <Check className="w-2.5 h-2.5" />}
                          </div>
                        </button>

                        <div className="col-span-4 md:col-span-6 flex items-center gap-3 min-w-0">
                          <div className="relative w-8 h-8 rounded border border-slate-800 overflow-hidden bg-slate-950 shrink-0">
                            {item.thumbnail ? (
                              <img src={item.thumbnail || undefined} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-700">
                                {item.type.startsWith("audio/") ? <Music className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex flex-col justify-center">
                            <span className="text-xs font-semibold text-slate-200 truncate block">{item.name}</span>
                            {item.tags && item.tags.length > 0 && (
                              <div className="flex items-center gap-1.5 truncate text-[9px] text-slate-550 pt-0.5">
                                {item.tags.map(t => `#${t}`).join(" ")}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="col-span-2 text-xs font-mono text-slate-400">{formatBytes(item.size)}</div>
                        
                        <div className="col-span-2 text-xs font-semibold text-indigo-400 hidden md:block truncate uppercase">
                          {item.category || "Other"}
                        </div>



                        <div className="col-span-2 text-right flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => triggerPlayMedia(item)}
                            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                            title="Play"
                            id={`play-list-btn-${item.id}`}
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                          
                          {(item.type.startsWith("image/") || item.type.startsWith("audio/")) && (
                            <button
                              onClick={() => setEditorMediaItem(item)}
                              className="p-1.5 text-indigo-400 hover:text-white hover:bg-indigo-950 rounded-lg transition-all cursor-pointer"
                              title="Trimmer Editor"
                              id={`edit-list-btn-${item.id}`}
                            >
                              <Scissors className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            onClick={async () => await onSaveMediaItem({ ...item, favourite: !item.favourite })}
                            className={`p-1.5 rounded-lg transition-all cursor-pointer ${item.favourite ? "text-amber-400" : "text-slate-550 hover:text-slate-300"}`}
                            title="Star"
                            id={`star-list-btn-${item.id}`}
                          >
                            <Star className={`w-3.5 h-3.5 ${item.favourite ? "fill-current" : ""}`} />
                          </button>
                          <button
                            onClick={() => setActiveDetailItem(item)}
                            className="p-1.5 text-slate-500 hover:text-slate-350 hover:bg-slate-800 rounded-lg transition-all"
                            title="Properties Drawer"
                            id={`info-list-btn-${item.id}`}
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          ) : (
            /* Skeletons/Empty states layout */
            <div className="rounded-3xl border-2 border-dashed border-slate-800 p-12 text-center max-w-xl mx-auto" id="explorer-empty-widget">
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-full w-fit mx-auto mb-4 text-slate-600">
                <Plus className="w-8 h-8" />
              </div>
              <h4 className="text-base font-bold text-white">No items match your search constraints</h4>
              <p className="text-slate-500 text-xs mt-1 max-w-sm mx-auto">
                No indexed media items matched your combined filters. Select a different tag index category, clear the search bar query, or upload files directly.
              </p>
              <button
                onClick={resetAdvancedFilters}
                className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 mt-5 rounded-xl text-xs font-semibold bg-indigo-500 hover:bg-indigo-600 text-white shadow"
                id="empty-state-upload"
              >
                Reset All Filters
              </button>
            </div>
          )}

        </div>
      </div>



      {/* Advanced File Properties & Metadata Detail Drawer / Overlay Modal */}
      {activeDetailItem && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          id="item-detail-modal"
          onClick={() => setActiveDetailItem(null)}
        >
          <div 
            className="w-full max-w-md bg-slate-900 border border-slate-850 rounded-3xl p-6 shadow-[0_0_50px_rgba(30,41,59,0.5)] border-t border-t-slate-700 relative space-y-6 max-h-[95vh] overflow-y-auto ring-1 ring-slate-800/80"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveDetailItem(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-all"
              id="close-detail-modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex gap-4" id="detail-header-block">
              <div className="w-16 h-16 rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shrink-0">
                {activeDetailItem.thumbnail ? (
                  <img src={activeDetailItem.thumbnail || undefined} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-650">
                    <Music className="w-6 h-6" />
                  </div>
                )}
              </div>
              {!isEditingName ? (
                <div className="min-w-0 flex-1 block">
                  <span className="text-xs font-mono font-bold tracking-wider text-slate-500 uppercase">PROPERTIES INSIGHT</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-sm font-bold text-slate-100 truncate max-w-[200px]" title={activeDetailItem.name}>
                      {activeDetailItem.name}
                    </span>
                    <button
                      onClick={() => {
                        setEditingNameText(activeDetailItem.name);
                        setIsEditingName(true);
                      }}
                      className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-all cursor-pointer shrink-0"
                      title="Rename File"
                      id="rename-file-trigger-btn"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="text-[10px] bg-slate-800 border border-slate-700 px-2 py-0.5 rounded text-slate-400 uppercase font-mono mt-1 w-fit block">
                    {activeDetailItem.type}
                  </span>
                </div>
              ) : (
                <div className="min-w-0 flex-1 block">
                  <span className="text-xs font-mono font-bold tracking-wider text-slate-500 uppercase">PROPERTIES INSIGHT</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <input
                      type="text"
                      value={editingNameText}
                      onChange={(e) => setEditingNameText(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 flex-1"
                      id="rename-file-input"
                      onKeyDown={async (e) => {
                        if (e.key === "Enter") {
                          if (editingNameText.trim() && editingNameText.trim() !== activeDetailItem.name) {
                            const updatedItem = {
                              ...activeDetailItem,
                              name: editingNameText.trim()
                            };
                            await onSaveMediaItem(updatedItem);
                            setActiveDetailItem(updatedItem);
                          }
                          setIsEditingName(false);
                        } else if (e.key === "Escape") {
                          setIsEditingName(false);
                        }
                      }}
                      autoFocus
                    />
                    <button
                      onClick={async () => {
                        if (editingNameText.trim() && editingNameText.trim() !== activeDetailItem.name) {
                          const updatedItem = {
                            ...activeDetailItem,
                            name: editingNameText.trim()
                          };
                          await onSaveMediaItem(updatedItem);
                          setActiveDetailItem(updatedItem);
                        }
                        setIsEditingName(false);
                      }}
                      className="p-1 px-1.5 bg-indigo-600 hover:bg-indigo-500 rounded text-white text-xs font-bold font-mono transition-all cursor-pointer shrink-0"
                      id="rename-file-save-btn"
                      title="Save name"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => setIsEditingName(false)}
                      className="p-1 px-1.5 bg-slate-850 hover:bg-slate-805 rounded text-slate-300 text-xs font-bold font-mono transition-all cursor-pointer shrink-0"
                      id="rename-file-cancel-btn"
                      title="Cancel"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="text-[10px] bg-slate-800 border border-slate-700 px-2 py-0.5 rounded text-slate-400 uppercase font-mono mt-1.5 w-fit block">
                    {activeDetailItem.type}
                  </span>
                </div>
              )}
            </div>

            {/* Category Association Dropdown */}
            <div className="space-y-2 p-4 bg-slate-950/50 border border-slate-850 rounded-2xl" id="detail-category-assigner">
              <span className="text-xs font-bold text-slate-300 block">Assigned Category</span>
              <div className="flex gap-2">
                <select
                  value={activeDetailItem.category || "Other"}
                  onChange={async (e) => {
                    const updatedItem = {
                      ...activeDetailItem,
                      category: e.target.value
                    };
                    await onSaveMediaItem(updatedItem);
                    setActiveDetailItem(updatedItem);
                  }}
                  className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 flex-1 cursor-pointer"
                  id="detail-category-select"
                >
                  {allCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                
                <button
                  type="button"
                  onClick={() => {
                    const name = window.prompt("Define a new category name (e.g. Work, Vacation, Archive):");
                    if (name && name.trim()) {
                      handleCreateCategory(name);
                      // Auto-assign the item immediately too
                      const camelName = name.trim().charAt(0).toUpperCase() + name.trim().slice(1);
                      const updatedItem = {
                        ...activeDetailItem,
                        category: camelName
                      };
                      onSaveMediaItem(updatedItem);
                      setActiveDetailItem(updatedItem);
                    }
                  }}
                  className="px-3 bg-slate-850 hover:bg-slate-800 border border-slate-750 text-xs font-bold text-indigo-400 rounded-xl shrink-0"
                  id="create-new-category-btn"
                >
                  Define New
                </button>
              </div>
            </div>

            {/* Standard Media Data points */}
            <div className="grid grid-cols-2 gap-4 text-xs font-mono bg-slate-950/20 p-3.5 border border-slate-850/50 rounded-xl shadow-inner" id="detail-fields">
              <div>
                <span className="text-slate-500 block text-[10px]">DISK CONTENT SIZE</span>
                <span className="text-slate-205 mt-0.5 block">{formatBytes(activeDetailItem.size)}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">INDEXED DATE</span>
                <span className="text-slate-205 mt-0.5 block">
                  {new Date(activeDetailItem.addedAt).toLocaleDateString()}
                </span>
              </div>

              <div>
                <span className="text-slate-500 block text-[10px]">DURATION TIMELINE</span>
                <span className="text-slate-205 mt-0.5 block truncate">
                  {activeDetailItem.duration !== undefined 
                    ? `${activeDetailItem.duration.toFixed(1)} seconds` 
                    : "—"
                  }
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">VIRTUAL FOLDER</span>
                <span className="text-slate-205 mt-0.5 block leading-tight">{activeDetailItem.folderPath || "/"}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">LAST ACCESSED</span>
                <span className="text-slate-105 mt-0.5 block truncate">
                  {activeDetailItem.lastPlayedAt 
                    ? new Date(activeDetailItem.lastPlayedAt).toLocaleDateString() 
                    : "Never played"
                  }
                </span>
              </div>
            </div>

            {/* Manage Folder Relocation Option */}
            <div className="space-y-2" id="detail-folder-relocator">
              <button
                onClick={() => setShowMoveFolderSelect(!showMoveFolderSelect)}
                className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-800 hover:border-slate-705 bg-slate-900/55 text-xs text-slate-300 font-semibold text-left"
                id="move-folder-select-trigger"
              >
                <span className="flex items-center gap-1.5 leading-none">
                  <Move className="w-3.5 h-3.5 text-indigo-400" />
                  Move to another Virtual Folder
                </span>
                <ChevronRight className={`w-3.5 h-3.5 transition-transform shrink-0 ${showMoveFolderSelect ? "rotate-90" : ""}`} />
              </button>

              {showMoveFolderSelect && (
                <div className="p-2 border border-slate-800 rounded-xl bg-slate-950 max-h-36 overflow-y-auto space-y-1" id="detail-move-folder-picker">
                  {folderList.map((folderPath) => (
                    <button
                      key={folderPath}
                      onClick={() => handleMoveFileToFolder(activeDetailItem.id, folderPath)}
                      className={`w-full text-left p-1.5 rounded text-xs transition-colors truncate flex items-center justify-between ${
                        activeDetailItem.folderPath === folderPath
                          ? "bg-indigo-500/10 text-indigo-300 font-bold"
                          : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                      }`}
                      id={`move-folder-target-${folderPath}`}
                    >
                      <span>{folderPath === "/" ? "Home (Root)" : folderPath}</span>
                      {activeDetailItem.folderPath === folderPath && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Custom Tag Badge Creator */}
            <div className="space-y-3" id="detail-tags-block">
              <span className="text-xs font-bold text-slate-300 block">Custom Tag Items</span>
              <div className="flex flex-wrap gap-1.5" id="detail-tags-sandbox">
                {activeDetailItem.tags && activeDetailItem.tags.map(tag => (
                  <span 
                    key={tag} 
                    className="flex items-center gap-1.5 bg-slate-850 border border-slate-800 text-slate-300 text-xs py-1 px-2.5 rounded-full uppercase font-mono font-bold"
                    id={`active-tag-badge-${tag}`}
                  >
                    #{tag}
                    <button 
                      onClick={() => handleRemoveTag(tag)}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {(!activeDetailItem.tags || activeDetailItem.tags.length === 0) && (
                  <span className="text-[10px] text-slate-600 block">No custom tags associated yet.</span>
                )}
              </div>

              <div className="flex gap-2" id="detail-tag-input-group">
                <input
                  type="text"
                  placeholder="Insert custom tag (e.g. Work, Vacation)..."
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 flex-1"
                  id="tag-name-input"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddNewTag();
                  }}
                />
                <button
                  onClick={handleAddNewTag}
                  className={`px-3 focus:outline-none rounded-xl text-xs font-semibold text-white ${accentClass}`}
                  id="add-tag-submit"
                >
                  Add Tag
                </button>
              </div>
            </div>

            {/* Primary Actions stack: Play, Edit/Trim, Download, Trash */}
            <div className="flex flex-col gap-2 pt-3 border-t border-slate-850" id="detail-primary-actions-stack">
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    triggerPlayMedia(activeDetailItem);
                    setActiveDetailItem(null);
                  }}
                  className={`cursor-pointer flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl text-xs font-bold text-white flex-1 ${accentClass}`}
                  id="detail-row-play-btn"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play File
                </button>

                {(activeDetailItem.type.startsWith("image/") || activeDetailItem.type.startsWith("audio/")) && (
                  <button
                    onClick={() => {
                      setEditorMediaItem(activeDetailItem);
                      setActiveDetailItem(null); // Close sidebar details modal
                    }}
                    className="cursor-pointer flex items-center justify-center gap-1.5 py-3 px-4 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/10 text-indigo-400 rounded-xl text-xs font-bold flex-1"
                    id="detail-row-edit-btn"
                  >
                    <Scissors className="w-3.5 h-3.5 shrink-0" />
                    Edit / Trim Asset
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2 w-full animate-fade-in">
                {singleDeleteStage === "confirm" ? (
                  <div className="p-4 bg-rose-950/20 border border-slate-800 rounded-2xl flex flex-col gap-2.5 w-full text-left">
                    <span className="text-xs text-rose-400 font-bold leading-tight block">
                      Delete this file permanently?
                    </span>
                    <span className="text-[10px] text-slate-400 leading-normal block">
                      This will irreversibly remove the media file from your secure private database.
                    </span>
                    <div className="flex gap-2 justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => setSingleDeleteStage("idle")}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer transition-all border border-slate-800"
                        id="cancel-single-delete-btn"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteMediaItem(activeDetailItem.id);
                          setActiveDetailItem(null);
                          setSingleDeleteStage("idle");
                        }}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5"
                        id="detail-row-trash-btn"
                      >
                        <Trash className="w-3.5 h-3.5" />
                        Delete File
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2 w-full">
                    <button
                      onClick={() => triggerDownload(activeDetailItem)}
                      className="cursor-pointer flex items-center justify-center gap-1.5 py-2.5 px-4 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex-1"
                      id="detail-row-download-btn"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                    <button
                      onClick={() => setSingleDeleteStage("confirm")}
                      className="p-2.5 bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-slate-750 text-rose-500 rounded-xl transition-all"
                      title="Delete Media File"
                      id="detail-row-trash-btn"
                    >
                      <Trash className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Editor Modal Overlays integration */}
      {editorMediaItem && (
        <MediaEditor
          item={editorMediaItem}
          onClose={() => setEditorMediaItem(null)}
          onSave={async (updatedItem, saveAsNew) => {
            await onSaveMediaItem(updatedItem);
            // If the item that was edited is active in details drawer, refresh it in parent detail stage too
            if (activeDetailItem?.id === updatedItem.id && !saveAsNew) {
              setActiveDetailItem(updatedItem);
            }
          }}
          accentClass={accentClass}
        />
      )}
    </div>
  );
}
