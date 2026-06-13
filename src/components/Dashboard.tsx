/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { 
  Film, Music, Image as ImageIcon, FileText, 
  Shapes, HardDrive, Star, Play, ArrowRight, Clock, Plus 
} from "lucide-react";
import { LibraryStats, MediaItem } from "../services/db";

interface DashboardProps {
  stats: LibraryStats;
  mediaItems: MediaItem[];
  recentPlayed: MediaItem[];
  favourites: MediaItem[];
  onSelectCategory: (category: string) => void;
  onPlayMedia: (item: MediaItem) => void;
  onNavigateToUpload: () => void;
  accentClass: string;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

export default function Dashboard({
  stats,
  mediaItems,
  recentPlayed,
  favourites,
  onSelectCategory,
  onPlayMedia,
  onNavigateToUpload,
  accentClass
}: DashboardProps) {
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);

  // Compute storage percent
  const storagePercent = Math.min(100, (stats.usedBytes / stats.quotaBytes) * 100);

  // Categories definition
  const categories = [
    { key: "video", label: "Videos", count: stats.byType.video.count, size: stats.byType.video.size, icon: <Film className="w-5 h-5 text-indigo-400" />, color: "#6366f1", bgClass: "bg-indigo-500/15" },
    { key: "audio", label: "Audio", count: stats.byType.audio.count, size: stats.byType.audio.size, icon: <Music className="w-5 h-5 text-emerald-400" />, color: "#10b981", bgClass: "bg-emerald-500/15" },
    { key: "image", label: "Images", count: stats.byType.image.count, size: stats.byType.image.size, icon: <ImageIcon className="w-5 h-5 text-violet-400" />, color: "#8b5cf6", bgClass: "bg-violet-500/15" },
    { key: "document", label: "Documents", count: stats.byType.document.count, size: stats.byType.document.size, icon: <FileText className="w-5 h-5 text-amber-400" />, color: "#f59e0b", bgClass: "bg-amber-500/15" },
    { key: "other", label: "Other Files", count: stats.byType.other.count, size: stats.byType.other.size, icon: <Shapes className="w-5 h-5 text-rose-400" />, color: "#f43f5e", bgClass: "bg-rose-500/15" }
  ];

  // Prepare custom SVG Donut Chart data
  const chartItems = categories.filter(c => c.size > 0);
  const totalChartSize = chartItems.reduce((acc, c) => acc + c.size, 0);

  let currentAngle = 0;
  const sizeWithAngles = chartItems.map(item => {
    const percentage = item.size / (totalChartSize || 1);
    const angle = percentage * 360;
    const itemData = {
      ...item,
      percentage,
      startAngle: currentAngle,
      endAngle: currentAngle + angle
    };
    currentAngle += angle;
    return itemData;
  });

  // Calculate donut path parameters
  const radius = 60;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="space-y-8 animate-fade-in font-sans" id="dashboard-root">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-r from-slate-900/50 via-slate-900/30 to-transparent p-6 rounded-2xl border border-slate-800/80 backdrop-blur-sm" id="dashboard-welcome">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Your Local Workspace</h2>
          <p className="text-slate-400 text-sm mt-1">
            Welcome back! You have fully private access to <span className="font-semibold text-slate-200">{mediaItems.length} media files</span>—100% locally saved on this browser instance.
          </p>
        </div>
        <button
          onClick={onNavigateToUpload}
          className={`cursor-pointer flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-md hover:shadow-lg hover:scale-[1.02] ${accentClass} text-white`}
          id="dash-add-files-btn"
        >
          <Plus className="w-4 h-4" />
          Add Media Files
        </button>
      </div>

      {/* Stats Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" id="dashboard-stats-grid">
        {/* Dynamic Storage Meter */}
        <div className="p-6 bg-slate-900/40 rounded-2xl border border-slate-800/80 flex flex-col justify-between" id="dash-storage-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-indigo-500/10 rounded-xl border border-indigo-500/20 text-indigo-400">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-mono text-slate-500 block">LOCAL STORAGE ESTIMATE</span>
                <span className="text-sm font-semibold text-slate-200">Device Allocation</span>
              </div>
            </div>
            <span className="text-xs bg-slate-800 px-2 py-1 rounded font-mono font-bold text-slate-400">
              {storagePercent.toFixed(1)}% Used
            </span>
          </div>

          <div className="space-y-3" id="dash-storage-meter">
            <div className="flex justify-between text-xs font-mono text-slate-400">
              <span>{formatBytes(stats.totalSize)} indexed</span>
              <span>Available: {formatBytes(stats.quotaBytes - stats.usedBytes)}</span>
            </div>
            <div className="w-full bg-slate-800 h-3.5 rounded-full overflow-hidden border border-slate-700/30 p-0.5 shadow-inner">
              <div 
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500 transition-all duration-1000"
                style={{ width: `${storagePercent}%` }}
              />
            </div>
            <p className="text-slate-500 text-[11px] leading-relaxed">
              Browser allocates space based on device space constraints. Files stay on your device disk.
            </p>
          </div>
        </div>

        {/* Categorized Proportions (Graphic Visualizer) */}
        <div className="lg:col-span-2 p-6 bg-slate-900/40 rounded-2xl border border-slate-800/80" id="dash-chart-card">
          <span className="text-xs font-mono text-slate-500 block mb-4">LIBRARY ALLOCATION BY TYPE</span>
          
          <div className="flex flex-col md:flex-row items-center justify-around gap-6" id="dash-donut-container">
            {/* Donut SVG */}
            {totalChartSize > 0 ? (
              <div className="relative w-36 h-36 shrink-0" id="dash-donut-svg">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 150 150">
                  {/* Outer circle background */}
                  <circle 
                    cx="75" cy="75" r={radius} 
                    fill="transparent" 
                    stroke="#1e293b" 
                    strokeWidth={strokeWidth} 
                  />

                  {sizeWithAngles.map((segment) => {
                    // Compute stroke-dasharray & offset
                    const dashArray = `${(segment.percentage * circumference).toFixed(1)} ${circumference.toFixed(1)}`;
                    const strokeOffset = -((segment.startAngle / 360) * circumference).toFixed(1);

                    return (
                      <circle
                        key={segment.key}
                        cx="75"
                        cy="75"
                        r={radius}
                        fill="transparent"
                        stroke={segment.color}
                        strokeWidth={strokeWidth}
                        strokeDasharray={dashArray}
                        strokeDashoffset={strokeOffset}
                        strokeLinecap="round"
                        style={{ transition: "stroke-width 0.2s" }}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredSegment(segment.key)}
                        onMouseLeave={() => setHoveredSegment(null)}
                      />
                    );
                  })}
                </svg>

                {/* Donut Inner Text */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  {hoveredSegment ? (
                    (() => {
                      const segObj = categories.find(c => c.key === hoveredSegment);
                      return (
                        <>
                          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">{segObj?.label}</span>
                          <span className="text-sm font-bold text-white mt-0.5">{formatBytes(segObj?.size || 0)}</span>
                        </>
                      );
                    })()
                  ) : (
                    <>
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total</span>
                      <span className="text-base font-bold text-white mt-0.5">{formatBytes(stats.totalSize)}</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="w-36 h-36 rounded-full border border-dashed border-slate-700/60 flex items-center justify-center text-slate-500 text-xs text-center p-4">
                No indexed media files yet
              </div>
            )}

            {/* Custom Interactive Legend */}
            <div className="grid grid-cols-2 gap-4 w-full" id="dash-chart-legend">
              {categories.map((c) => {
                const isHovered = hoveredSegment === c.key;
                return (
                  <button
                    key={c.key}
                    onClick={() => onSelectCategory(c.key)}
                    onMouseEnter={() => setHoveredSegment(c.key)}
                    onMouseLeave={() => setHoveredSegment(null)}
                    disabled={c.count === 0}
                    className={`cursor-pointer flex items-center gap-3 p-2 rounded-xl text-left border transition-all ${
                      isHovered 
                        ? "bg-slate-800/80 border-slate-600 shadow" 
                        : "bg-slate-950/20 border-transparent hover:bg-slate-900/50 hover:border-slate-800/30"
                    } ${c.count === 0 ? "opacity-40 cursor-default" : ""}`}
                    id={`dash-legend-item-${c.key}`}
                  >
                    <div className="w-1.5 h-7 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <div className="truncate">
                      <span className="text-xs font-semibold text-slate-200 block truncate">{c.label}</span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {c.count} items ({formatBytes(c.size)})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Categories Cards Quick Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4" id="dashboard-categories-dock">
        {categories.map((c) => (
          <button
            key={c.key}
            onClick={() => onSelectCategory(c.key)}
            className="group relative flex flex-col justify-between p-4 rounded-2xl border border-slate-800/65 bg-slate-900/10 hover:bg-slate-900/50 hover:border-slate-700/50 hover:-translate-y-0.5 hover:shadow transition-all text-left cursor-pointer"
            id={`dash-dock-card-${c.key}`}
          >
            <div className={`p-2.5 rounded-xl border border-slate-800 w-fit mb-4 group-hover:scale-105 transition-transform ${c.bgClass}`}>
              {c.icon}
            </div>
            <div>
              <span className="text-sm font-semibold text-slate-200 block">{c.label}</span>
              <span className="text-xs font-mono text-slate-500 mt-0.5 block">{c.count} files</span>
            </div>
            <span className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity text-slate-500 group-hover:text-slate-300">
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        ))}
      </div>

      {/* Grid of Favourites & Recent Access */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8" id="dashboard-reception-grid">
        {/* Favourites Section */}
        <div className="space-y-4" id="dash-favourites-block">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400/20" />
              <h3 className="text-base font-bold text-white tracking-tight">Starred Favourites</h3>
            </div>
            <button 
              onClick={() => onSelectCategory("favourites")}
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1.5 font-semibold cursor-pointer"
            >
              See all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3" id="dash-favs-list">
            {favourites.length > 0 ? (
              favourites.slice(0, 4).map((item) => (
                <div 
                  key={item.id} 
                  className="group flex items-center justify-between p-3 rounded-xl border border-slate-800/60 bg-slate-900/10 hover:bg-slate-900/60 transition-all"
                  id={`dash-fav-row-${item.id}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-slate-800 bg-slate-950">
                      {item.thumbnail ? (
                        <img 
                          src={item.thumbnail || undefined} 
                          alt="" 
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500">
                          {item.type.startsWith("audio/") ? <Music className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-200 block truncate leading-medium">{item.name}</span>
                      <span className="text-[10px] font-mono text-slate-500 block uppercase tracking-wide mt-0.5">
                        {item.type.split("/")[0]} • {formatBytes(item.size)}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => onPlayMedia(item)}
                    className="p-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white shrink-0 group-hover:scale-105 transition-all cursor-pointer"
                    id={`dash-play-fav-btn-${item.id}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-slate-500 text-xs">
                Star files in the Library explorer for instant dashboard access.
              </div>
            )}
          </div>
        </div>

        {/* Recently Played Logs */}
        <div className="space-y-4" id="dash-history-block">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-400" />
              <h3 className="text-base font-bold text-white tracking-tight">Recent Sessions</h3>
            </div>
            <button 
              onClick={() => onSelectCategory("recent")}
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1.5 font-semibold cursor-pointer"
            >
              See all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3" id="dash-history-list">
            {recentPlayed.length > 0 ? (
              recentPlayed.slice(0, 4).map((item) => (
                <div 
                  key={item.id} 
                  className="group flex items-center justify-between p-3 rounded-xl border border-slate-800/60 bg-slate-900/10 hover:bg-slate-900/60 transition-all"
                  id={`dash-history-row-${item.id}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-slate-800 bg-slate-950">
                      {item.thumbnail ? (
                        <img 
                          src={item.thumbnail || undefined} 
                          alt="" 
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500">
                          {item.type.startsWith("audio/") ? <Music className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-200 block truncate leading-medium">{item.name}</span>
                      <span className="text-[10px] font-mono text-slate-500 block uppercase tracking-wide mt-0.5">
                        {item.type.split("/")[0]} • Played {item.lastPlayedAt ? new Date(item.lastPlayedAt).toLocaleDateString() : ""}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => onPlayMedia(item)}
                    className="p-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white shrink-0 group-hover:scale-105 transition-all cursor-pointer"
                    id={`dash-play-history-btn-${item.id}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-slate-500 text-xs">
                Your media listening and watching history will appear here.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
