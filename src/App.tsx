/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import Onboarding from "./components/Onboarding";
import Dashboard from "./components/Dashboard";
import MediaExplorer from "./components/MediaExplorer";
import Settings from "./components/Settings";
import MediaPlayer from "./components/MediaPlayer";

import { 
  getAllMediaItems, getPlaylists, getSetting, saveMediaItem, 
  savePlaylist, deleteMediaItem, deletePlaylist, getStorageStats, LibraryStats, MediaItem, Playlist, saveSetting 
} from "./services/db";

import { 
  HardDrive, Compass, ListMusic, Settings as SettingsIcon, 
  ChevronUp, Play, Pause, Maximize2, Shield, LayoutGrid, Check, Sparkles, X,
  Star, Music, Film, Image as ImageIcon
} from "lucide-react";

export default function App() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [activeView, setActiveView] = useState<"dashboard" | "explorer" | "settings">("dashboard");
  
  // Database States
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [stats, setStats] = useState<LibraryStats | null>(null);

  // Active Player States
  const [activePlayerItem, setActivePlayerItem] = useState<MediaItem | null>(null);
  const [playerQueue, setPlayerQueue] = useState<MediaItem[]>([]);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [playerIsPlaying, setPlayerIsPlaying] = useState(false);

  // Appearance Prefs
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [accent, setAccent] = useState<string>("indigo");

  // Sidebar Layout States
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [autoCloseEnabled, setAutoCloseEnabled] = useState(true);

  // Load entire core DB items on mount
  const syncWorkspaceData = async () => {
    try {
      const items = await getAllMediaItems();
      const lists = await getPlaylists();

      // Auto-purge any remnant pre-loaded welcome seed tracks if already persisted
      const welcomeItems = items.filter(
        item => item.id.startsWith("welcome-audio-") || item.name === "Welcome Ambient Chime.wav"
      );

      let finalItems = items;
      if (welcomeItems.length > 0) {
        for (const wItem of welcomeItems) {
          await deleteMediaItem(wItem.id);
        }
        finalItems = await getAllMediaItems();
      }

      const dbStats = await getStorageStats(finalItems);

      setMediaItems(finalItems);
      setPlaylists(lists);
      setStats(dbStats);

      // Restore custom aesthetics
      const onboardState = await getSetting("onboardingCompleted", false);
      const savedTheme = await getSetting("theme", "dark" as "dark" | "light");
      const savedAccent = await getSetting("accentColor", "indigo");

      setOnboardingCompleted(onboardState);
      setTheme(savedTheme);
      setAccent(savedAccent);
    } catch (err) {
      console.error("Critical IndexedDB loading error:", err);
    } finally {
      setIsLoaded(true);
    }
  };

  useEffect(() => {
    syncWorkspaceData();
  }, []);

  // Sync index body background classes with theme preferences
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.add("light");
      root.classList.remove("dark");
    } else {
      root.classList.add("dark");
      root.classList.remove("light");
    }
  }, [theme]);

  // Accent Helpers maps
  const accentAesthetic = useMemo(() => {
    switch (accent) {
      case "emerald":
        return {
          bg: "bg-emerald-600 hover:bg-emerald-500 hover:shadow-emerald-950/20",
          text: "text-emerald-400",
          border: "border-emerald-500/20",
          ring: "ring-emerald-500/30",
          glow: "from-emerald-500/10",
        };
      case "violet":
        return {
          bg: "bg-violet-600 hover:bg-violet-500 hover:shadow-violet-950/20",
          text: "text-violet-400",
          border: "border-violet-500/20",
          ring: "ring-violet-500/30",
          glow: "from-violet-500/10",
        };
      case "amber":
        return {
          bg: "bg-amber-500 hover:bg-amber-400 hover:shadow-amber-950/20",
          text: "text-amber-400",
          border: "border-amber-500/20",
          ring: "ring-amber-500/30",
          glow: "from-amber-500/10",
        };
      case "rose":
        return {
          bg: "bg-rose-600 hover:bg-rose-500 hover:shadow-rose-950/20",
          text: "text-rose-400",
          border: "border-rose-500/20",
          ring: "ring-rose-500/30",
          glow: "from-rose-500/10",
        };
      case "slate":
        return {
          bg: "bg-slate-600 hover:bg-slate-500 hover:shadow-slate-950/20",
          text: "text-slate-400",
          border: "border-slate-500/20",
          ring: "ring-slate-500/30",
          glow: "from-slate-500/10",
        };
      default: // indigo default
        return {
          bg: "bg-indigo-600 hover:bg-indigo-500 hover:shadow-indigo-950/20",
          text: "text-indigo-400",
          border: "border-indigo-500/20",
          ring: "ring-indigo-500/30",
          glow: "from-indigo-500/10",
        };
    }
  }, [accent]);

  // Database CRUD binders
  const handleSaveMedia = async (item: MediaItem) => {
    await saveMediaItem(item);
    await syncWorkspaceData();
  };

  const handleDeleteMedia = async (id: string) => {
    await deleteMediaItem(id);
    if (activePlayerItem?.id === id) {
      setActivePlayerItem(null);
      setPlayerQueue([]);
    }
    await syncWorkspaceData();
  };

  const handleCreatePlaylist = async (name: string, description?: string) => {
    await savePlaylist({
      id: `playlist-${Date.now()}`,
      name,
      description: description || "",
      createdAt: new Date().toISOString(),
      mediaIds: []
    });
    await syncWorkspaceData();
  };

  const handleUpdatePlaylist = async (p: Playlist) => {
    await savePlaylist(p);
    await syncWorkspaceData();
  };

  const handleDeletePlaylist = async (id: string) => {
    await deletePlaylist(id);
    await syncWorkspaceData();
  };

  const handleAddMediaToPlaylist = async (mediaId: string, playlistId: string) => {
    const list = playlists.find(p => p.id === playlistId);
    if (list && !list.mediaIds.includes(mediaId)) {
      list.mediaIds.push(mediaId);
      await savePlaylist(list);
      await syncWorkspaceData();
    }
  };

  const handleRemoveMediaFromPlaylist = async (mediaId: string, playlistId: string) => {
    const list = playlists.find(p => p.id === playlistId);
    if (list) {
      list.mediaIds = list.mediaIds.filter(id => id !== mediaId);
      await savePlaylist(list);
      await syncWorkspaceData();
    }
  };

  // Sidebar Menu categories
  const menuItems = [
    { key: "dashboard" as const, label: "Home Dashboard", icon: <LayoutGrid className="w-4 h-4" /> },
    { key: "explorer" as const, label: "Media Explorer", icon: <Compass className="w-4 h-4" /> },
    { key: "settings" as const, label: "Settings Hub", icon: <SettingsIcon className="w-4 h-4" /> },
  ];

  // Active Player controller loops
  const handlePlayMedia = (item: MediaItem, queueList?: MediaItem[]) => {
    setActivePlayerItem(item);
    setPlayerIsPlaying(true);
    if (queueList && queueList.length > 0) {
      setPlayerQueue(queueList);
    } else {
      setPlayerQueue([item]);
    }
    setIsPlayerFullscreen(true); // Expose primary screen
  };

  const handlePlayPlaylistQueue = (items: MediaItem[]) => {
    if (items.length === 0) return;
    setActivePlayerItem(items[0]);
    setPlayerQueue(items);
    setPlayerIsPlaying(true);
    setIsPlayerFullscreen(true);
  };

  const playNextItemInQueue = () => {
    if (playerQueue.length <= 1 || !activePlayerItem) return;
    const activeIndex = playerQueue.findIndex(item => item.id === activePlayerItem.id);
    let nextIndex = activeIndex + 1;
    if (nextIndex >= playerQueue.length) {
      nextIndex = 0; // Wrap around
    }
    setActivePlayerItem(playerQueue[nextIndex]);
  };

  const playPrevItemInQueue = () => {
    if (playerQueue.length <= 1 || !activePlayerItem) return;
    const activeIndex = playerQueue.findIndex(item => item.id === activePlayerItem.id);
    let prevIndex = activeIndex - 1;
    if (prevIndex < 0) {
      prevIndex = playerQueue.length - 1; // Wrap around
    }
    setActivePlayerItem(playerQueue[prevIndex]);
  };

  // Keyboard shortcut listener binder
  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      if (!activePlayerItem) return;

      const tag = (e.target as HTMLElement).tagName.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      if (e.code === "Space") {
        e.preventDefault();
        const media = document.getElementById("video-player-frame") as HTMLVideoElement ||
                      document.getElementById("audio-source-hook") as HTMLAudioElement;
        if (media) {
          if (media.paused) {
            media.play().catch(() => {});
            setPlayerIsPlaying(true);
          } else {
            media.pause();
            setPlayerIsPlaying(false);
          }
        }
      }

      if (e.code === "ArrowRight") {
        const media = document.getElementById("video-player-frame") as HTMLVideoElement ||
                      document.getElementById("audio-source-hook") as HTMLAudioElement;
        if (media) {
          media.currentTime = Math.min(media.duration || 0, media.currentTime + 10);
        }
      }

      if (e.code === "ArrowLeft") {
        const media = document.getElementById("video-player-frame") as HTMLVideoElement ||
                      document.getElementById("audio-source-hook") as HTMLAudioElement;
        if (media) {
          media.currentTime = Math.max(0, media.currentTime - 10);
        }
      }

      if (e.code === "KeyM") {
        const media = document.getElementById("video-player-frame") as HTMLVideoElement ||
                      document.getElementById("audio-source-hook") as HTMLAudioElement;
        if (media) {
          media.muted = !media.muted;
        }
      }

      if (e.code === "KeyF") {
        // Fullscreen
        const btn = document.getElementById("fs-video-btn");
        if (btn) btn.click();
      }

      if (e.code === "Escape") {
        setIsPlayerFullscreen(false);
      }
    };

    window.addEventListener("keydown", handleGlobalShortcuts);
    return () => window.removeEventListener("keydown", handleGlobalShortcuts);
  }, [activePlayerItem]);

  // Loading skeleton layout
  if (!isLoaded) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-slate-100 font-sans" id="loading-spinner-layout">
        <div className="relative w-16 h-16 mb-4">
          <div className="absolute inset-0 rounded-full border-4 border-indigo-500/10" />
          <div className="absolute inset-0 rounded-full border-4 border-t-indigo-500 animate-spin" />
        </div>
        <span className="text-xs font-mono tracking-widest uppercase text-slate-500">Unpacking local media room...</span>
      </div>
    );
  }

  // First time onboarding redirect
  if (!onboardingCompleted) {
    return (
      <Onboarding 
        onComplete={async (selectedTheme, selectedAccent) => {
          setOnboardingCompleted(true);
          setTheme(selectedTheme);
          setAccent(selectedAccent);
          await syncWorkspaceData();
        }}
      />
    );
  }

  // Dashboard calculations shortcuts
  const recentPlayedList = mediaItems.filter(item => !!item.lastPlayedAt);
  const favouritesList = mediaItems.filter(item => item.favourite);

  return (
    <div className={`min-h-screen font-sans flex flex-col md:flex-row transition-colors duration-200 ${
      theme === "light" ? "bg-slate-50 text-slate-900" : "bg-slate-950 text-slate-100"
    }`} id="main-layout-root">
      
      {/* Decorative gradient blur header background */}
      <div className="absolute top-0 right-0 w-[500px] h-[350px] bg-indigo-500/5 rounded-full blur-[100px] pointer-events-none -z-10" />

      {/* Global Sidebar layout */}
      <aside className={`w-full ${
        isSidebarCollapsed ? "md:w-20" : "md:w-64"
      } shrink-0 border-b md:border-b-0 md:border-r flex flex-row md:flex-col justify-between p-4 ${
        isSidebarCollapsed ? "md:p-4" : "md:p-6"
      } z-20 transition-all duration-300 ease-in-out ${
        theme === "light" ? "bg-white border-slate-200" : "bg-slate-900/40 border-slate-800/80 backdrop-blur-md"
      }`} id="app-left-sidebar">
        
        <div className="flex flex-row md:flex-col items-center md:items-start justify-between w-full md:h-full gap-6">
          {/* Brand Logo header */}
          <div className={`flex items-center ${isSidebarCollapsed ? "md:justify-center" : ""} gap-2.5 pb-0 md:pb-6 border-b-0 md:border-b border-slate-800/50 w-full`} id="brand-header">
            <div className={`p-2 rounded-xl text-white transition-all shrink-0 ${accentAesthetic.bg}`}>
              <Shield className="w-5 h-5 fill-current" />
            </div>
            {!isSidebarCollapsed && (
              <div className="hidden md:block animate-fade-in text-left">
                <span className="text-sm font-extrabold tracking-tight text-white block">SandBox Media</span>
                <span className="text-[10px] font-mono text-slate-500 block uppercase tracking-wide">Secure Local Player</span>
              </div>
            )}
            <div className="md:hidden block text-left">
              <span className="text-sm font-extrabold tracking-tight text-white block">SandBox Media</span>
            </div>
          </div>

          {/* Nav Links items list */}
          <nav className="flex flex-row md:flex-col gap-2 flex-1 md:w-full mt-0 md:mt-6 overflow-x-auto md:overflow-x-visible shrink-0 pb-1 md:pb-0" id="sidebar-navigation">
            {menuItems.map((item) => {
              const isActive = activeView === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    setActiveView(item.key);
                    if (autoCloseEnabled) {
                      setIsSidebarCollapsed(true);
                    }
                  }}
                  className={`cursor-pointer flex items-center gap-3 py-2.5 px-4 rounded-xl text-xs font-semibold tracking-tight transition-all shrink-0 ${
                    isActive 
                      ? `${accentAesthetic.bg} text-white shadow-md shadow-black/15`
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/20"
                  } ${isSidebarCollapsed ? "md:justify-center md:px-3" : ""}`}
                  id={`nav-link-${item.key}`}
                  title={isSidebarCollapsed ? item.label : undefined}
                >
                  <div className="shrink-0">{item.icon}</div>
                  <span className={`${isSidebarCollapsed ? "md:hidden" : ""} inline`}>{item.label}</span>
                </button>
              );
          })}

          {/* Starred Favourites section inside sidebar navigation */}
          {isSidebarCollapsed ? (
            <div className="hidden md:flex flex-col items-center mt-4 pt-4 border-t border-slate-800/40 w-full animate-fade-in" id="sidebar-starred-collapsed-section">
              <div className="relative p-2 bg-slate-950/40 rounded-xl border border-slate-850 text-slate-500 shrink-0 select-none" title={`${favouritesList.length} Starred Favourites`}>
                <Star className="w-4 h-4 text-amber-500 fill-amber-500/10 animate-pulse" />
                {favouritesList.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-500 font-mono text-[8px] font-bold text-white ring-1 ring-slate-900">
                    {favouritesList.length}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="hidden md:flex flex-col mt-6 pt-4 border-t border-slate-800/40 w-full shrink-0 animate-fade-in" id="sidebar-starred-expanded-section">
              <div className="flex items-center justify-between mb-2.5 px-2 select-none" id="sidebar-starred-header">
                <span className="text-[10px] font-bold font-mono tracking-wider uppercase text-slate-505 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500/10" />
                  Starred Matches
                </span>
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-950 border border-slate-800 text-slate-500">
                  {favouritesList.length}
                </span>
              </div>
              
              <div className="flex flex-col gap-1.5 max-h-[160px] overflow-y-auto pr-1 select-none scrollbar-thin scrollbar-thumb-slate-800" id="sidebar-starred-list">
                {favouritesList.length > 0 ? (
                  favouritesList.map((item) => {
                    let itemIcon = <Compass className="w-3.5 h-3.5" />;
                    if (item.type.startsWith("audio/")) itemIcon = <Music className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
                    else if (item.type.startsWith("video/")) itemIcon = <Film className="w-3.5 h-3.5 text-rose-455 shrink-0" />;
                    else if (item.type.startsWith("image/")) itemIcon = <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;

                    return (
                      <div
                        key={item.id}
                        className="group flex items-center justify-between p-1.5 rounded-xl text-[11px] text-slate-400 hover:text-slate-100 hover:bg-slate-900/30 transition-all border border-transparent hover:border-slate-800/40"
                        id={`sidebar-starred-item-${item.id}`}
                      >
                        <button
                          onClick={() => handlePlayMedia(item, mediaItems)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                          title={`Play ${item.name}`}
                        >
                          <div className="shrink-0">{itemIcon}</div>
                          <span className="truncate font-medium">{item.name}</span>
                        </button>
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await handleSaveMedia({ ...item, favourite: false });
                          }}
                          className="p-1 opacity-0 group-hover:opacity-100 transition-all text-slate-500 hover:text-rose-450 hover:bg-slate-850/50 rounded-lg shrink-0 cursor-pointer"
                          title="Unstar"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-[10px] text-slate-550 px-2 py-3 bg-slate-950/20 border border-dashed border-slate-900 rounded-xl text-center">
                    No starred matches.
                  </div>
                )}
              </div>
            </div>
          )}
          </nav>

          {/* Sidebar Controls (Collapse & Auto-Close) */}
          <div className={`hidden md:flex ${isSidebarCollapsed ? "flex-col items-center gap-3 py-2 border-t border-slate-800/40 w-full" : "flex-col gap-2 py-4 border-t border-slate-800/40 w-full"} transition-all`} id="sidebar-controls">
            {/* Collapse Toggle Row */}
            <div className={`flex items-center ${isSidebarCollapsed ? "justify-center" : "justify-between"} gap-2 w-full`}>
              {!isSidebarCollapsed && (
                <span className="text-[10px] font-mono tracking-wider uppercase text-slate-500">Navigation</span>
              )}
              <button
                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                className="p-1.5 bg-slate-950 hover:bg-slate-900 border border-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer transition-all shrink-0"
                title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                id="sidebar-toggle-collapse-btn"
              >
                {isSidebarCollapsed ? (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                )}
              </button>
            </div>

            {/* Auto-Close Mode Toggle */}
            <button
              onClick={() => {
                const updated = !autoCloseEnabled;
                setAutoCloseEnabled(updated);
                if (updated) {
                  setIsSidebarCollapsed(true);
                }
              }}
              className={`flex items-center ${isSidebarCollapsed ? "justify-center p-1" : "justify-between py-1.5 px-2 bg-slate-950 hover:bg-slate-900 rounded-lg border border-slate-800"} transition-all text-left text-[11px] font-medium cursor-pointer w-full ${
                autoCloseEnabled ? "text-slate-200" : "text-slate-500 hover:text-slate-400"
              }`}
              id="sidebar-toggle-autoclose-btn"
              title="Auto-close sidebar after switching views"
            >
              {!isSidebarCollapsed && (
                <div className="flex flex-col text-left">
                  <span className="text-xs font-semibold">Auto-Close Mode</span>
                  <span className="text-[9px] text-slate-500 font-normal">Collapses on navigation</span>
                </div>
              )}
              
              <div className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-250 ease-in-out focus:outline-none ${
                autoCloseEnabled ? accentAesthetic.bg : "bg-slate-800"
              }`}>
                <span className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow ring-0 transition duration-250 ease-in-out ${
                  autoCloseEnabled ? "translate-x-3 animate-pulse" : "translate-x-0"
                }`} />
              </div>
            </button>
          </div>

          {/* Simple privacy and storage indicator footer for desktop */}
          {!isSidebarCollapsed && (
            <div className="hidden md:flex flex-col gap-1 w-full bg-slate-900/20 p-3.5 border border-slate-800/50 rounded-xl mt-auto animate-fade-in" id="sidebar-footer-stats">
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 font-bold uppercase overflow-hidden">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                DISK SECURED
              </div>
              <p className="text-[10px] text-slate-550 leading-relaxed mt-1 text-left">
                Data local sandbox only. All processing runs right inside your Web browser thread.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Main Container contents panel */}
      <main className="flex-1 overflow-y-auto p-4 md:p-8 pb-32" id="main-content-flow">
        {stats && (
          <>
            {activeView === "dashboard" && (
              <Dashboard 
                stats={stats}
                mediaItems={mediaItems}
                recentPlayed={recentPlayedList}
                favourites={favouritesList}
                onSelectCategory={(cat) => {
                  if (["video", "audio", "image", "document", "other"].includes(cat)) {
                    setActiveView("explorer");
                  } else {
                    setActiveView("explorer");
                  }
                }}
                onPlayMedia={(item) => handlePlayMedia(item, mediaItems)}
                onNavigateToUpload={() => setActiveView("explorer")}
                accentClass={accentAesthetic.bg}
              />
            )}

            {activeView === "explorer" && (
              <MediaExplorer 
                mediaItems={mediaItems}
                playlists={playlists}
                onPlayMedia={(item) => handlePlayMedia(item, mediaItems)}
                onSaveMediaItem={handleSaveMedia}
                onDeleteMediaItem={handleDeleteMedia}
                onCreatePlaylist={handleCreatePlaylist}
                onAddToPlaylist={handleAddMediaToPlaylist}
                onRemoveFromPlaylist={handleRemoveMediaFromPlaylist}
                activeFilter="all"
                setActiveFilter={() => {}}
                accentClass={accentAesthetic.bg}
                accentColor={accent}
              />
            )}

            {activeView === "settings" && (
              <Settings 
                currentTheme={theme}
                currentAccent={accent}
                onThemeChange={(t) => {
                  setTheme(t);
                  saveSetting("theme", t);
                }}
                onAccentChange={(a) => {
                  setAccent(a);
                  saveSetting("accentColor", a);
                }}
                onDatabaseWiped={syncWorkspaceData}
                accentClass={accentAesthetic.bg}
              />
            )}
          </>
        )}
      </main>

      {/* Persistent global bottom audio-playback widget drawer (background audio playing) */}
      {activePlayerItem && (
        <div 
          onClick={() => setIsPlayerFullscreen(true)}
          className={`fixed bottom-4 right-4 md:right-8 left-4 md:left-auto z-40 bg-slate-900 border border-slate-800 p-3 rounded-2xl shadow-2xl flex items-center justify-between gap-5 cursor-pointer max-w-full md:max-w-sm animate-fade-in hover:-translate-y-0.5 hover:border-slate-750 transition-all ${accentAesthetic.ring} ring-1`}
          id="background-compact-player"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-slate-950 border border-slate-800 flex items-center justify-center">
              {activePlayerItem.thumbnail ? (
                <img src={activePlayerItem.thumbnail || undefined} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <Compass className="w-4 h-4 text-slate-600" />
              )}
            </div>
            
            <div className="min-w-0">
              <span className="text-[10px] font-mono text-indigo-400 font-bold uppercase tracking-wider block">
                NOW PLAYING
              </span>
              <span className="text-xs font-bold text-white block truncate leading-medium">
                {activePlayerItem.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setIsPlayerFullscreen(true)}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-850 rounded-lg"
              title="Expand Player to full-screen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setActivePlayerItem(null);
                setPlayerQueue([]);
              }}
              className="p-1.5 text-slate-400 hover:text-rose-450 hover:bg-slate-850 rounded-lg cursor-pointer transition-all"
              title="Cancel playback"
              id="cancel-now-playing-btn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Primary Full Media Player Overlay */}
      {isPlayerFullscreen && activePlayerItem && (
        <MediaPlayer 
          activeItem={activePlayerItem}
          queue={playerQueue}
          onPlayNext={playNextItemInQueue}
          onPlayPrev={playPrevItemInQueue}
          onClose={() => setIsPlayerFullscreen(false)}
          accentClass={accentAesthetic.bg}
        />
      )}

    </div>
  );
}
