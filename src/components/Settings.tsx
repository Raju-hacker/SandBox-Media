/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from "react";
import { 
  Settings as SettingsIcon, Sun, Moon, Upload, Download, Trash2, 
  HelpCircle, Keyboard, Check, ShieldAlert, Paintbrush, Database 
} from "lucide-react";
import { getAllMediaItems, getPlaylists, saveMediaItem, savePlaylist, clearAllDatabase } from "../services/db";

interface SettingsProps {
  currentTheme: "dark" | "light";
  currentAccent: string;
  onThemeChange: (theme: "dark" | "light") => void;
  onAccentChange: (accent: string) => void;
  onDatabaseWiped: () => void;
  accentClass: string;
}

const ACCENTS = [
  { name: "indigo", label: "Indigo Royal", bg: "bg-indigo-600", text: "text-indigo-400" },
  { name: "emerald", label: "Emerald Life", bg: "bg-emerald-600", text: "text-emerald-400" },
  { name: "violet", label: "Midnight Amethyst", bg: "bg-violet-600", text: "text-violet-400" },
  { name: "amber", label: "Solar Amber", bg: "bg-amber-500", text: "text-amber-400" },
  { name: "rose", label: "Rose Velvet", bg: "bg-rose-600", text: "text-rose-400" },
  { name: "slate", label: "Graphite Slate", bg: "bg-slate-600", text: "text-slate-400" },
];

export default function Settings({
  currentTheme,
  currentAccent,
  onThemeChange,
  onAccentChange,
  onDatabaseWiped,
  accentClass
}: SettingsProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState("");
  const [purgeStage, setPurgeStage] = useState<"idle" | "confirm1" | "confirm2">("idle");
  const fileImporterRef = useRef<HTMLInputElement>(null);

  // Helper converter: convert Blob to base64 string
  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64data = reader.result as string;
        resolve(base64data);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  // Helper converter: base64 back to Blob
  const base64ToBlob = (base64Url: string): Blob => {
    const parts = base64Url.split(";base64,");
    const mimeType = parts[0].split(":")[1];
    const byteString = atob(parts[1]);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type: mimeType });
  };

  // Export fully unified IndexedDB workspace (metadata + playlists + actual binary data in base64)
  const handleExportBackup = async () => {
    setIsExporting(true);
    try {
      const media = await getAllMediaItems();
      const playlists = await getPlaylists();

      const serializedMedia = [];
      for (const item of media) {
        setImportStatus(`Serializing binary stream for "${item.name}"...`);
        const b64 = await blobToBase64(item.blob);
        serializedMedia.push({
          id: item.id,
          name: item.name,
          type: item.type,
          size: item.size,
          addedAt: item.addedAt,
          favourite: item.favourite,
          lastPlayedAt: item.lastPlayedAt,
          tags: item.tags,
          playlistIds: item.playlistIds,
          thumbnail: item.thumbnail,
          duration: item.duration,
          folderPath: item.folderPath,
          b64: b64 // Attach actual file content base64
        });
      }

      const backupPackage = {
        exportedAt: new Date().toISOString(),
        version: 1,
        media: serializedMedia,
        playlists: playlists
      };

      const jsonStr = JSON.stringify(backupPackage);
      const outputBlob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(outputBlob);

      const a = document.createElement("a");
      a.href = url;
      a.download = `Local_Library_Backup_${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Backup build failure:", err);
      alert("Failed to build offline JSON bundle.");
    } finally {
      setIsExporting(false);
      setImportStatus("");
    }
  };

  // Import JSON backup and write fully back elements
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".json")) {
      setIsImporting(false);
      setImportStatus("Error: Only .json backup files are supported.");
      alert("Invalid backup file: Please upload a valid JSON backup file.");
      e.target.value = "";
      return;
    }

    setIsImporting(true);
    setImportStatus("Parsing catalog JSON packaging...");

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const rawText = evt.target?.result as string;
        let backupPackage: any;
        try {
          backupPackage = JSON.parse(rawText);
        } catch (parseError) {
          throw new Error("The file content is not a valid JSON document.");
        }

        if (!backupPackage || typeof backupPackage !== "object" || !backupPackage.media || !backupPackage.playlists) {
          throw new Error("Invalid backup format structure keys.");
        }

        const mediaArray = backupPackage.media;
        const playlistArray = backupPackage.playlists;

        // Restore media items
        for (let i = 0; i < mediaArray.length; i++) {
          const item = mediaArray[i];
          setImportStatus(`Restoring binary disk track ${i + 1}/${mediaArray.length}: "${item.name}"...`);
          
          let fileBlob: Blob;
          if (item.b64) {
            fileBlob = base64ToBlob(item.b64);
          } else {
            // fallback dummy blob
            fileBlob = new Blob([], { type: item.type });
          }

          await saveMediaItem({
            id: item.id,
            name: item.name,
            type: item.type,
            size: item.size,
            blob: fileBlob,
            addedAt: item.addedAt || new Date().toISOString(),
            favourite: !!item.favourite,
            lastPlayedAt: item.lastPlayedAt,
            tags: item.tags || [],
            playlistIds: item.playlistIds || [],
            thumbnail: item.thumbnail,
            duration: item.duration,
            folderPath: item.folderPath || "/"
          });
        }

        // Restore playlists
        for (const playlist of playlistArray) {
          await savePlaylist(playlist);
        }

        setImportStatus("Import success! Fully completed.");
        setTimeout(() => {
          onDatabaseWiped(); // Triggers refresh of parental states
          setIsImporting(false);
          setImportStatus("");
        }, 1200);

      } catch (err: any) {
        console.warn("Backup restoration warning:", err.message || err);
        alert(err.message || "Corrupted or invalid offline database format.");
        setIsImporting(false);
        setImportStatus(err.message || "Import failed.");
      } finally {
        if (e.target) e.target.value = "";
      }
    };
    reader.readAsText(file);
  };

  // Standard erase db
  const handleClearDatabase = async () => {
    await clearAllDatabase();
    onDatabaseWiped();
    setPurgeStage("idle");
  };

  return (
    <div className="space-y-8 animate-fade-in font-sans max-w-4xl mx-auto" id="settings-root">
      
      {/* Settings title block */}
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">System Preferences</h1>
        <p className="text-slate-400 text-sm mt-1">
          Adjust sandbox appearances, review security controls, or handle secure local offline library backup exports.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="settings-grid">
        
        {/* Vibe and theme customizing block */}
        <div className="p-6 bg-slate-905 border border-slate-800 rounded-3xl space-y-6" id="settings-vibe-card">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
            <div className="p-2 bg-indigo-500/10 rounded-xl border border-indigo-500/15 text-indigo-400">
              <Paintbrush className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">Display Layout & Themes</h2>
              <p className="text-[11px] text-slate-500 font-mono">Customise workspace visuals</p>
            </div>
          </div>

          {/* Mode switch */}
          <div className="space-y-3" id="lightmode-selection">
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase block">
              1. Space Layout Mode
            </span>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => onThemeChange("dark")}
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  currentTheme === "dark"
                    ? "bg-slate-800 border-slate-600 text-white shadow"
                    : "bg-slate-950/20 border-slate-850 text-slate-400 hover:text-slate-200"
                }`}
                id="pref-dark-btn"
              >
                <Moon className="w-4 h-4 text-indigo-400" />
                Onyx Dark
              </button>
              <button
                onClick={() => onThemeChange("light")}
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  currentTheme === "light"
                    ? "bg-slate-100 border-slate-300 text-slate-900 shadow-md"
                    : "bg-slate-950/20 border-slate-850 text-slate-400 hover:text-slate-200"
                }`}
                id="pref-light-btn"
              >
                <Sun className="w-4 h-4 text-amber-500" />
                Paper Light
              </button>
            </div>
          </div>

          {/* Color accent palette */}
          <div className="space-y-3" id="accent-selection">
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase block">
              2. Signature Brand Accent
            </span>
            <div className="grid grid-cols-3 gap-2">
              {ACCENTS.map((acc) => (
                <button
                  key={acc.name}
                  onClick={() => onAccentChange(acc.name)}
                  className={`group relative flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                    currentAccent === acc.name
                      ? `${acc.bg} border-transparent text-white shadow-lg shadow-black/10`
                      : "bg-slate-950/20 border-slate-850 text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                  }`}
                  id={`pref-accent-${acc.name}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${currentAccent === acc.name ? "bg-white" : acc.bg} shrink-0`} />
                  <span className="truncate">{acc.label.split(" ")[1] || acc.label}</span>
                  {currentAccent === acc.name && (
                    <span className="absolute top-1 right-1 bg-white/25 p-0.5 rounded-full">
                      <Check className="w-2 h-2 text-white" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Database backup & restoration sandbox */}
        <div className="p-6 bg-slate-905 border border-slate-800 rounded-3xl space-y-6" id="settings-storage-card">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
            <div className="p-2 bg-emerald-500/10 rounded-xl border border-emerald-500/15 text-emerald-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">Disaster Recovery & Backups</h2>
              <p className="text-[11px] text-slate-500 font-mono">Preserve library structures offline</p>
            </div>
          </div>

          <div className="space-y-4" id="backup-restore-controllers">
            <p className="text-slate-400 text-xs leading-relaxed">
              Since all media content is kept on this sandbox index, clearing browser cookies/cache or swapping devices normally resets the database. Download offline packages to easily export and import everything.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                disabled={isExporting || isImporting}
                onClick={handleExportBackup}
                className="cursor-pointer flex items-center justify-center gap-1.5 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-100 disabled:opacity-50 rounded-xl text-xs font-semibold flex-1 shadow"
                id="export-backup-btn"
              >
                <Download className="w-4 h-4 text-emerald-400 animate-pulse" />
                {isExporting ? "Cooking JSON..." : "Export Library Backup"}
              </button>

              <button
                disabled={isExporting || isImporting}
                onClick={() => fileImporterRef.current?.click()}
                className="cursor-pointer flex items-center justify-center gap-1.5 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-100 disabled:opacity-50 rounded-xl text-xs font-semibold flex-1 shadow"
                id="import-backup-btn"
              >
                <Upload className="w-4 h-4 text-indigo-400" />
                Import Backup
              </button>
              <input
                type="file"
                ref={fileImporterRef}
                onChange={handleImportBackup}
                accept=".json"
                className="hidden"
              />
            </div>

            {importStatus && (
              <div className="p-3 bg-indigo-500/10 border border-indigo-400/20 rounded-xl font-mono text-[10px] text-indigo-300">
                {importStatus}
              </div>
            )}
          </div>
        </div>

        {/* Keyboard shortcuts list */}
        <div className="p-6 bg-slate-905 border border-slate-800 rounded-3xl md:col-span-2 space-y-6" id="settings-shortcuts-card">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
            <div className="p-2 bg-amber-500/10 rounded-xl border border-amber-500/15 text-amber-400">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">Global Accessibility & Shortcuts</h2>
              <p className="text-[11px] text-slate-500 font-mono">Control playback instantly</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4" id="keyboard-bindings">
            {[
              { keys: "SPACEBAR", action: "Play / Pause media" },
              { keys: "RIGHT ARROW", action: "Fast Forward (+10s)" },
              { keys: "LEFT ARROW", action: "Seek Rewind (-10s)" },
              { keys: "M KEY", action: "Mute / Unmute sound" },
            ].map((shortcut, i) => (
              <div key={i} className="p-3 bg-slate-950/40 border border-slate-900 rounded-2xl flex flex-col justify-between" id={`shortcut-binding-${i}`}>
                <span className="text-[11px] font-mono bg-slate-800 border border-slate-750 px-2 py-1 rounded text-white font-bold tracking-tight w-fit">
                  {shortcut.keys}
                </span>
                <span className="text-xs text-slate-400 mt-2 block">{shortcut.action}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Emergency purge database */}
        {purgeStage === "idle" && (
          <div className="p-6 bg-rose-500/5 border border-rose-500/15 rounded-3xl md:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4" id="settings-purge-card">
            <div className="flex items-start gap-3.5">
              <ShieldAlert className="w-6 h-6 text-rose-500 animate-pulse shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-rose-500">Purge Memory System</h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed max-w-xl">
                  Clearing library elements immediately and permanently deletes all files, folders, and curated musical playlists contained within this browser instance sandboxed database. All data is written locally and can never be retrieved unless you created a backup JSON file first.
                </p>
              </div>
            </div>

            <button
              onClick={() => setPurgeStage("confirm1")}
              className="cursor-pointer max-w-xs shrink-0 flex items-center justify-center gap-1.5 py-2.5 px-5 bg-rose-950 text-rose-300 border border-rose-500/25 hover:bg-rose-900 hover:text-white transition-all rounded-xl text-xs font-semibold shadow animate-pulse"
              id="emergency-purge-btn"
            >
              <Trash2 className="w-4 h-4" />
              Purge Local Storage
            </button>
          </div>
        )}

        {purgeStage === "confirm1" && (
          <div className="p-6 bg-rose-950/10 border border-rose-500/30 rounded-3xl md:col-span-2 flex flex-col gap-4 animate-fade-in" id="settings-purge-card">
            <div className="flex items-start gap-3.5">
              <ShieldAlert className="w-6 h-6 text-rose-400 animate-bounce shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-rose-400 text-left">Confirm Purge Action (Step 1 of 2)</h3>
                <p className="text-xs text-rose-200/80 mt-1.5 leading-relaxed max-w-2xl">
                  Are you absolutely sure? This will permanently erase all custom media files, metadata, categories, tags, and curated musical playlists from your sandboxed IndexedDB database. This action is completely irreversible!
                </p>
              </div>
            </div>
            
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPurgeStage("idle")}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition-all"
                id="cancel-purge-btn-1"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setPurgeStage("confirm2")}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-lg shadow-rose-950/25 transition-all"
                id="proceed-purge-btn-1"
              >
                I Understand, Continue
              </button>
            </div>
          </div>
        )}

        {purgeStage === "confirm2" && (
          <div className="p-6 bg-rose-950/20 border-2 border-rose-600/55 rounded-3xl md:col-span-2 flex flex-col gap-4 animate-fade-in" id="settings-purge-card">
            <div className="flex items-start gap-3.5">
              <ShieldAlert className="w-6 h-6 text-rose-500 animate-pulse shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-rose-400 text-left">Final Confirmation Check (Step 2 of 2)</h3>
                <p className="text-xs text-rose-100 mt-1.5 leading-relaxed max-w-2xl">
                  This is your final checkpoint. Clicking the purge button below will fully delete the database and sync empty workspace states instantly. 
                </p>
              </div>
            </div>
            
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPurgeStage("idle")}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition-all"
                id="abort-purge-btn"
              >
                Abort Deletion
              </button>
              <button
                type="button"
                onClick={handleClearDatabase}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-lg shadow-rose-950/40 animate-pulse flex items-center gap-1.5 transition-all"
                id="emergency-purge-btn"
              >
                <Trash2 className="w-4 h-4" />
                Yes, Purge Memory System Now
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
