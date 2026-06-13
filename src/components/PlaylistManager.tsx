/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { Plus, Trash2, Play, ArrowUp, ArrowDown, Music, X, ChevronRight, Check } from "lucide-react";
import { MediaItem, Playlist } from "../services/db";
import { formatBytes } from "./Dashboard";

interface PlaylistManagerProps {
  playlists: Playlist[];
  mediaItems: MediaItem[];
  onCreatePlaylist: (name: string, description?: string) => Promise<void>;
  onDeletePlaylist: (id: string) => Promise<void>;
  onUpdatePlaylist: (playlist: Playlist) => Promise<void>;
  onPlayMedia: (item: MediaItem) => void;
  onPlayPlaylistQueue: (mediaItems: MediaItem[]) => void;
  accentClass: string;
}

export default function PlaylistManager({
  playlists,
  mediaItems,
  onCreatePlaylist,
  onDeletePlaylist,
  onUpdatePlaylist,
  onPlayMedia,
  onPlayPlaylistQueue,
  accentClass,
}: PlaylistManagerProps) {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isDeleteConfirming, setIsDeleteConfirming] = useState(false);

  useEffect(() => {
    setIsDeleteConfirming(false);
  }, [selectedPlaylistId]);

  const activePlaylist = playlists.find(p => p.id === selectedPlaylistId);

  // Map playlist media IDs to actual items
  const playlistItems = activePlaylist
    ? activePlaylist.mediaIds
        .map(id => mediaItems.find(item => item.id === id))
        .filter((item): item is MediaItem => !!item)
    : [];

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;

    await onCreatePlaylist(newPlaylistName.trim(), newPlaylistDesc.trim());
    setNewPlaylistName("");
    setNewPlaylistDesc("");
    setShowCreateForm(false);
  };

  const handleRemoveTrack = async (mediaId: string) => {
    if (!activePlaylist) return;
    const updated = {
      ...activePlaylist,
      mediaIds: activePlaylist.mediaIds.filter(id => id !== mediaId)
    };
    await onUpdatePlaylist(updated);
  };

  const handleMoveTrack = async (index: number, direction: "up" | "down") => {
    if (!activePlaylist) return;
    const items = [...activePlaylist.mediaIds];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    
    if (targetIdx < 0 || targetIdx >= items.length) return;

    // Swap
    const temp = items[index];
    items[index] = items[targetIdx];
    items[targetIdx] = temp;

    await onUpdatePlaylist({
      ...activePlaylist,
      mediaIds: items
    });
  };

  // Helper to obtain a playlist mockup cover using first item thumbnail
  const getPlaylistCover = (playlist: Playlist) => {
    const firstId = playlist.mediaIds[0];
    if (firstId) {
      const match = mediaItems.find(m => m.id === firstId);
      if (match?.thumbnail) return match.thumbnail;
    }
    return null;
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in font-sans" id="playlist-manager-root">
      {/* Playlists Left Sidebar */}
      <div className="space-y-4" id="playlist-list-pane">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white tracking-tight">Your Playlists</h2>
          <button
            onClick={() => setShowCreateForm(prev => !prev)}
            className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer"
            id="open-create-playlist-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            New Playlist
          </button>
        </div>

        {showCreateForm && (
          <form 
            onSubmit={handleCreatePlaylist} 
            className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-3"
            id="create-playlist-form"
          >
            <div>
              <span className="text-[10px] font-mono text-slate-500 block mb-1">PLAYLIST NAME</span>
              <input
                type="text"
                required
                placeholder="E.g. Study Beats..."
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-250 focus:outline-none focus:border-indigo-500"
                id="new-playlist-name"
              />
            </div>
            <div>
              <span className="text-[10px] font-mono text-slate-500 block mb-1">SHORT DESCRIPTION</span>
              <input
                type="text"
                placeholder="Optional collection description..."
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-250 focus:outline-none focus:border-indigo-500"
                id="new-playlist-desc"
              />
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-slate-200"
                id="cancel-new-playlist"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`cursor-pointer px-4 py-1.5 rounded-xl text-xs font-semibold text-white ${accentClass}`}
                id="submit-new-playlist"
              >
                Create
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2" id="playlists-scroller">
          {playlists.length > 0 ? (
            playlists.map((p) => {
              const cover = getPlaylistCover(p);
              const isSelected = p.id === selectedPlaylistId;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedPlaylistId(p.id)}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? "bg-slate-800/80 border-slate-600 shadow-md"
                      : "bg-slate-900/10 border-slate-800/60 hover:bg-slate-900/40 hover:border-slate-700/50"
                  }`}
                  id={`playlist-row-${p.id}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {cover ? (
                        <img src={cover || undefined} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                        <Music className="w-5 h-5 text-slate-600" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-200 block truncate leading-tight">
                        {p.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 block uppercase mt-0.5">
                        {p.mediaIds.length} elements
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0 ml-1" />
                </button>
              );
            })
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-850 p-6 text-center text-slate-500 text-xs">
              No playlists found. Create one to compile custom music streams or movie cues local to this sandbox app.
            </div>
          )}
        </div>
      </div>

      {/* Playlists Contents Right Panel */}
      <div className="md:col-span-2 p-6 bg-slate-900/35 border border-slate-800/70 rounded-3xl" id="playlist-contents-pane">
        {selectedPlaylistId && activePlaylist ? (
          <div className="space-y-6" id="playlist-details-flow">
            {/* Playlist Info Panel */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-5" id="playlist-detail-header">
              <div>
                <span className="text-[10px] font-mono text-slate-500">PLAYLIST DIRECTORY</span>
                <h1 className="text-2xl font-bold text-white tracking-tight">{activePlaylist.name}</h1>
                {activePlaylist.description && (
                  <p className="text-slate-400 text-xs mt-1">{activePlaylist.description}</p>
                )}
              </div>

              <div className="flex gap-2">
                {playlistItems.length > 0 && (
                  <button
                    onClick={() => onPlayPlaylistQueue(playlistItems)}
                    className={`cursor-pointer flex items-center gap-1.5 py-1.5 px-4 rounded-xl text-xs font-semibold text-white ${accentClass}`}
                    id="play-entire-playlist-btn"
                  >
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                    Play Playlist
                  </button>
                )}

                {isDeleteConfirming ? (
                  <div className="flex items-center gap-1.5 bg-rose-950/20 border border-rose-500/30 px-3 py-1 rounded-xl animate-fade-in text-xs">
                    <span className="text-rose-300 font-bold">Delete Playlist?</span>
                    <button
                      onClick={async () => {
                        setSelectedPlaylistId(null);
                        await onDeletePlaylist(activePlaylist.id);
                        setIsDeleteConfirming(false);
                      }}
                      className="px-2 py-0.5 bg-rose-700 hover:bg-rose-600 text-white rounded font-bold cursor-pointer transition-all"
                      id="confirm-delete-playlist-btn"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDeleteConfirming(false)}
                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-750 text-slate-200 rounded font-bold cursor-pointer transition-all"
                      id="cancel-delete-playlist-btn"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setIsDeleteConfirming(true)}
                    className="p-2 border border-slate-800 hover:border-slate-750 text-rose-500 rounded-xl hover:bg-slate-950 transition-all cursor-pointer"
                    title="Delete Playlist Name"
                    id="delete-playlist-btn"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Playlist track rows */}
            <div className="space-y-2.5" id="playlist-rows-container">
              {playlistItems.length > 0 ? (
                playlistItems.map((item, index) => {
                  return (
                    <div
                      key={item.id}
                      className="group flex items-center justify-between p-2.5 bg-slate-905 border border-slate-800/50 rounded-xl hover:bg-slate-900/50 hover:border-slate-700/60 transition-all"
                      id={`p-track-row-${item.id}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[10px] font-mono text-slate-500 shrink-0 w-4 block text-center">
                          {index + 1}
                        </span>

                        <div className="w-9 h-9 rounded overflow-hidden border border-slate-800 shrink-0 bg-slate-950">
                          {item.thumbnail ? (
                            <img src={item.thumbnail || undefined} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-750">
                              <Music className="w-3.5 h-3.5" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <span 
                            onClick={() => onPlayMedia(item)}
                            className="text-xs font-semibold text-slate-200 block truncate hover:text-indigo-400 cursor-pointer"
                          >
                            {item.name}
                          </span>
                          <span className="text-[9px] font-mono text-slate-500 block uppercase">
                            {formatBytes(item.size)} • {item.type}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 select-none">
                        <button
                          disabled={index === 0}
                          onClick={() => handleMoveTrack(index, "up")}
                          className="p-1 rounded text-slate-500 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none"
                          title="Move Track Up"
                          id={`p-row-up-${item.id}`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          disabled={index === playlistItems.length - 1}
                          onClick={() => handleMoveTrack(index, "down")}
                          className="p-1 rounded text-slate-500 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none"
                          title="Move Track Down"
                          id={`p-row-down-${item.id}`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleRemoveTrack(item.id)}
                          className="p-1 rounded text-slate-500 hover:text-rose-500 hover:bg-slate-850"
                          title="Remove from playlist"
                          id={`p-row-remove-${item.id}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-800 p-12 text-center text-slate-500 text-xs">
                  This playlist is currently empty. Star or inspect files in your central &quot;Media Explorer&quot; tab, then use the &quot;Manage Playlists&quot; drawer to assign tracks here.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500" id="playlist-empty-state">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-full text-slate-650 mb-3.5">
              <Music className="w-8 h-8" />
            </div>
            <h4 className="text-sm font-semibold text-slate-350">No Playlist Chosen</h4>
            <p className="text-xs max-w-xs mt-1 leading-relaxed">
              Select an existing collection from the list, or create a brand new compilation sequence to sort and cue local media.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
