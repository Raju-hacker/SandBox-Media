/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { 
  X, Check, RotateCw, Crop, Sun, Contrast, Play, Pause, Scissors, 
  Save, RotateCcw, ImageIcon, Music, Trash, Copy, Sliders, AlertTriangle
} from "lucide-react";
import { MediaItem } from "../services/db";
import { generateThumbnail, createWavFile } from "../services/thumbnail";
import { formatBytes } from "./Dashboard";

interface MediaEditorProps {
  item: MediaItem;
  onClose: () => void;
  onSave: (updatedItem: MediaItem, saveAsNew: boolean) => Promise<void>;
  accentClass: string;
}

export default function MediaEditor({
  item,
  onClose,
  onSave,
  accentClass
}: MediaEditorProps) {
  const isImage = item.type.startsWith("image/");
  const isAudio = item.type.startsWith("audio/");

  // Core visual state
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // ====== IMAGE EDITOR STATE ======
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [activeFilter, setActiveFilter] = useState<"none" | "vintage" | "grayscale" | "invert" | "cool" | "warm">("none");
  
  // Cropping variables (percentage values 0-100)
  const [cropLeft, setCropLeft] = useState(0);
  const [cropRight, setCropRight] = useState(0);
  const [cropTop, setCropTop] = useState(0);
  const [cropBottom, setCropBottom] = useState(0);
  const [isCroppingOpen, setIsCroppingOpen] = useState(false);

  // ObjectURL for display
  const [mediaUrl, setMediaUrl] = useState<string>("");

  useEffect(() => {
    const url = URL.createObjectURL(item.blob);
    setMediaUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [item]);

  // ====== AUDIO EDITOR STATE ======
  const [audioDuration, setAudioDuration] = useState(item.duration || 0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(item.duration || 10);
  const [isPlayingTrim, setIsPlayingTrim] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);

  const audioRef = useRef<HTMLAudioElement>(null);
  const progressIntervalRef = useRef<number | null>(null);

  // Initialize trim limits
  useEffect(() => {
    if (isAudio) {
      if (item.duration) {
        setAudioDuration(item.duration);
        setTrimEnd(item.duration);
      } else {
        // Fallback: try loading file in temporary Audio to grab duration
        const tempAudio = new Audio(mediaUrl);
        tempAudio.onloadedmetadata = () => {
          setAudioDuration(tempAudio.duration || 10);
          setTrimEnd(tempAudio.duration || 10);
        };
      }
    }
  }, [isAudio, mediaUrl, item.duration]);

  // Handle Playback region constraint
  const handleTogglePlayTrim = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlayingTrim) {
      audio.pause();
      setIsPlayingTrim(false);
      clearProgressTracker();
    } else {
      audio.currentTime = trimStart;
      audio.play().catch(e => {
        console.error("Audio playback error:", e);
      });
      setIsPlayingTrim(true);
      startProgressTracker();
    }
  };

  const startProgressTracker = () => {
    clearProgressTracker();
    progressIntervalRef.current = window.setInterval(() => {
      const audio = audioRef.current;
      if (!audio) return;

      setPlaybackProgress(audio.currentTime);

      // Halt if it exceeds trim bounds
      if (audio.currentTime >= trimEnd) {
        audio.pause();
        audio.currentTime = trimStart;
        setIsPlayingTrim(false);
        clearProgressTracker();
      }
    }, 50) as unknown as number;
  };

  const clearProgressTracker = () => {
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearProgressTracker();
  }, []);

  // Sync sliders logic
  const handleTrimStartChange = (val: number) => {
    const cleanVal = Math.min(val, trimEnd - 0.5);
    setTrimStart(cleanVal);
    if (audioRef.current) {
      audioRef.current.currentTime = cleanVal;
    }
  };

  const handleTrimEndChange = (val: number) => {
    const cleanVal = Math.max(val, trimStart + 0.5);
    setTrimEnd(cleanVal);
  };

  // ====== SAVING ACTIONS ======
  const handleApplyImageEdits = async (asNewCopy: boolean) => {
    try {
      setIsProcessing(true);
      setErrorMsg("");

      // 1. Create offscreen canvas to perform operations
      const imageEl = new Image();
      imageEl.src = mediaUrl;
      await new Promise((res, rej) => {
        imageEl.onload = res;
        imageEl.onerror = () => rej(new Error("Unable to parse source image blob"));
      });

      const origW = imageEl.naturalWidth || imageEl.width;
      const origH = imageEl.naturalHeight || imageEl.height;

      // Calculate crops in pixels
      const pxLeft = Math.floor((cropLeft / 100) * origW);
      const pxRight = Math.floor((cropRight / 100) * origW);
      const pxTop = Math.floor((cropTop / 100) * origH);
      const pxBottom = Math.floor((cropBottom / 100) * origH);

      const croppedW = Math.max(10, origW - pxLeft - pxRight);
      const croppedH = Math.max(10, origH - pxTop - pxBottom);

      // Create cropped sub-canvas
      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = croppedW;
      cropCanvas.height = croppedH;
      const cropCtx = cropCanvas.getContext("2d");
      if (!cropCtx) throw new Error("Canvas context 2D initializing failed");

      // Draw standard cropped image chunk
      cropCtx.drawImage(
        imageEl,
        pxLeft, pxTop, croppedW, croppedH, // Source
        0, 0, croppedW, croppedH          // Destination
      );

      // Apply rotations and filters on final canvas
      const finalCanvas = document.createElement("canvas");
      
      const is90or270 = rotation === 90 || rotation === 270;
      finalCanvas.width = is90or270 ? croppedH : croppedW;
      finalCanvas.height = is90or270 ? croppedW : croppedH;

      const ctx = finalCanvas.getContext("2d");
      if (!ctx) throw new Error("Canvas final context build failed");

      // Set canvas filters
      let filterStr = "";
      if (activeFilter === "vintage") filterStr = "sepia(70%) saturate(120%) hue-rotate(-15deg)";
      else if (activeFilter === "grayscale") filterStr = "grayscale(100%)";
      else if (activeFilter === "invert") filterStr = "invert(100%)";
      else if (activeFilter === "cool") filterStr = "hue-rotate(30deg) saturate(90%) contrast(105%)";
      else if (activeFilter === "warm") filterStr = "sepia(25%) saturate(115%) brightness(105%)";

      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) ${filterStr}`;

      // Perform rotation transforms
      ctx.translate(finalCanvas.width / 2, finalCanvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(cropCanvas, -croppedW / 2, -croppedH / 2);

      // Convert canvas output to JPEG Blob
      const resultDataUrl = finalCanvas.toDataURL("image/jpeg", 0.92);
      const res = await fetch(resultDataUrl);
      const outputBlob = await res.blob();

      // Regenerate mini thumbnail
      const thumbnailMeta = await generateThumbnail(new File([outputBlob], item.name, { type: "image/jpeg" }));

      // Setup output MediaItem
      const savedName = asNewCopy 
        ? item.name.replace(/(\.[\w\d]+)$/, "_edited$1") 
        : item.name;

      const outputItem: MediaItem = {
        ...item,
        id: asNewCopy 
          ? `local-media-${Date.now()}-${Math.random().toString(36).substr(2, 9)}` 
          : item.id,
        name: savedName,
        size: outputBlob.size,
        blob: outputBlob,
        thumbnail: thumbnailMeta.thumbnail || item.thumbnail,
        addedAt: asNewCopy ? new Date().toISOString() : item.addedAt,
        type: "image/jpeg",
        resolution: `${finalCanvas.width}x${finalCanvas.height}`
      };

      await onSave(outputItem, asNewCopy);
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err?.message || "Failed to process image modifications");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApplyAudioTrim = async (asNewCopy: boolean) => {
    try {
      setIsProcessing(true);
      setErrorMsg("");

      // Playback halt
      if (isPlayingTrim && audioRef.current) {
        audioRef.current.pause();
        setIsPlayingTrim(false);
      }

      // 1. Decode original file's ArrayBuffer using dynamic Web Audio context
      const arrayBuffer = await item.blob.arrayBuffer();
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      setPlaybackProgress(0); // Loading visual update
      
      const originalBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      const sampleRate = originalBuffer.sampleRate;
      
      // Calculate start & end samples
      const startSample = Math.floor(trimStart * sampleRate);
      const endSample = Math.floor(trimEnd * sampleRate);
      const trimSamplesCount = Math.max(sampleRate, endSample - startSample);

      // Create Offline Audio Context matching original channels & sampleRate
      const offlineCtx = new OfflineAudioContext(
        originalBuffer.numberOfChannels,
        trimSamplesCount,
        sampleRate
      );

      // Configure audio source buffer node
      const source = offlineCtx.createBufferSource();
      source.buffer = originalBuffer;
      source.connect(offlineCtx.destination);
      
      // Start buffer slice playing at time=0, offset=trimStart, duration=trimDuration
      const trimDuration = trimEnd - trimStart;
      source.start(0, trimStart, trimDuration);

      const renderedBuffer = await offlineCtx.startRendering();

      // Encode output buffer back to single-channel (mono) standard WAV
      // For multi-channel safety, we grab channel 0 data
      const channelData = renderedBuffer.getChannelData(0);
      const wavBytes = createWavFile(channelData, sampleRate);
      const outputBlob = new Blob([wavBytes], { type: "audio/wav" });

      const savedName = asNewCopy 
        ? item.name.replace(/(\.[\w\d]+)$/, "_trimmed$1") 
        : item.name;

      const outputItem: MediaItem = {
        ...item,
        id: asNewCopy 
          ? `local-media-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
          : item.id,
        name: savedName,
        size: outputBlob.size,
        blob: outputBlob,
        duration: trimDuration,
        addedAt: asNewCopy ? new Date().toISOString() : item.addedAt,
        type: "audio/wav"
      };

      await onSave(outputItem, asNewCopy);
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err?.message || "Failed decoding audio. Some formats/sizes require system-decode limits.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Preset Filters Definitions
  const filterPresets = [
    { key: "none" as const, label: "Normal" },
    { key: "vintage" as const, label: "Sepia / Vintage" },
    { key: "grayscale" as const, label: "Noir Grayscale" },
    { key: "invert" as const, label: "Inverted Neon" },
    { key: "cool" as const, label: "Cold Breeze" },
    { key: "warm" as const, label: "Warm Summer" },
  ];

  // Aspect ratio crops helper configurations
  const applyCropPreset = (ratio: "1:1" | "16:9" | "4:3" | "free") => {
    if (ratio === "free") {
      setCropLeft(0);
      setCropRight(0);
      setCropTop(0);
      setCropBottom(0);
    } else if (ratio === "1:1") {
      setCropLeft(15);
      setCropRight(15);
      setCropTop(0);
      setCropBottom(0);
    } else if (ratio === "16:9") {
      setCropLeft(0);
      setCropRight(0);
      setCropTop(20);
      setCropBottom(20);
    } else if (ratio === "4:3") {
      setCropLeft(10);
      setCropRight(10);
      setCropTop(5);
      setCropBottom(5);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4" id="media-editor-root">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden shadow-2xl relative" id="editor-viewport">
        
        {/* Header toolbar */}
        <header className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-xl">
              {isImage ? <Crop className="w-5 h-5 animate-pulse" /> : <Scissors className="w-5 h-5 animate-pulse" />}
            </div>
            <div>
              <span className="text-[10px] font-mono text-indigo-400 font-bold tracking-widest uppercase">IN-BROWSER WORKSPACE</span>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <span>Edit &apos;{item.name}&apos;</span>
                <span className="text-[10px] bg-slate-800 border border-slate-700 px-1.5 py-0.2 rounded text-slate-450 uppercase font-mono">{formatBytes(item.size)}</span>
              </h3>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all"
            id="close-editor-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Inner layout flow */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          
          {/* LEFT SIDE: Media Visual Interface / Stage */}
          <div className="flex-1 bg-slate-950 flex items-center justify-center p-6 relative overflow-hidden" id="editor-canvas-stage">
            {isImage && (
              <div className="relative max-w-full max-h-[50vh] md:max-h-full flex items-center justify-center">
                
                {/* Crop boundary overlay handles */}
                <div 
                  className="relative transition-all overflow-hidden border border-dashed border-indigo-500 shadow-2xl"
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    clipPath: `inset(${cropTop}% ${cropRight}% ${cropBottom}% ${cropLeft}%)`,
                  }}
                >
                  <img
                    src={mediaUrl || undefined}
                    alt="Active Workspace Preview"
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-[45vh] md:max-h-[60vh] object-contain rounded"
                    style={{
                      filter: `brightness(${brightness}%) contrast(${contrast}%) ${
                        activeFilter === "vintage" ? "sepia(0.7) saturate(1.2) hue-rotate(-15deg)" :
                        activeFilter === "grayscale" ? "grayscale(1)" :
                        activeFilter === "invert" ? "invert(1)" :
                        activeFilter === "cool" ? "hue-rotate(30deg) saturate(0.9) contrast(1.05)" :
                        activeFilter === "warm" ? "sepia(0.25) saturate(1.15) brightness(1.05)" : "none"
                      }`
                    }}
                  />
                  {/* Highlight cropping active state */}
                  {isCroppingOpen && (
                    <div className="absolute inset-0 border-2 border-indigo-500 pointer-events-none bg-indigo-500/5 animate-pulse" />
                  )}
                </div>
              </div>
            )}

            {isAudio && (
              <div className="text-center space-y-6 w-full max-w-md bg-slate-905 p-8 border border-slate-800 rounded-2xl shadow-inner">
                <div className="w-20 h-20 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-2 relative">
                  {isPlayingTrim ? (
                    <span className="absolute inset-0 rounded-full border border-dashed border-emerald-500 animate-spin-slow" />
                  ) : null}
                  <Music className="w-10 h-10" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white uppercase">Client-Side PCM Trimming</h4>
                  <p className="text-xs text-slate-500 mt-1">Adjust the sliders in properties panel to bracket your trimmed audio timeline wave.</p>
                </div>

                <audio 
                  ref={audioRef}
                  src={mediaUrl || undefined}
                  className="hidden"
                />

                {/* Simulated wave audio track */}
                <div className="h-16 bg-slate-950 border border-slate-850 p-2.5 rounded-xl flex items-end gap-1 relative overflow-hidden">
                  
                  {/* Trimmed selection highlight indicator */}
                  <div 
                    className="absolute top-0 bottom-0 bg-emerald-500/5 border-l border-r border-dashed border-emerald-500/40 z-0"
                    style={{
                      left: `${(trimStart / audioDuration) * 100}%`,
                      right: `${100 - (trimEnd / audioDuration) * 100}%`
                    }}
                  />

                  {/* Playback progress cursor */}
                  <div 
                    className="absolute top-0 bottom-0 w-0.5 bg-indigo-400 z-10 transition-all duration-75"
                    style={{ left: `${(playbackProgress / audioDuration) * 100}%` }}
                  />

                  {/* Aesthetic waveform sticks */}
                  {Array.from({ length: 40 }).map((_, i) => {
                    const samplePct = i / 40;
                    const val = audioDuration ? (samplePct * audioDuration) : 0;
                    const isInsideTrim = val >= trimStart && val <= trimEnd;

                    // Generate a beautiful mock layout height wave
                    const hFactor = 15 + Math.abs(Math.sin(i * 0.9)) * 30 + (i % 3 === 0 ? 5 : 0);

                    return (
                      <div 
                        key={i} 
                        className={`flex-1 rounded-sm transition-colors z-10`}
                        style={{ 
                          height: `${hFactor}%`,
                          backgroundColor: isInsideTrim ? "#10b981" : "#374151"
                        }}
                      />
                    );
                  })}
                </div>

                {/* Range stats */}
                <div className="flex justify-between items-center text-xs font-mono text-slate-400">
                  <div className="text-left bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-850">
                    <span className="text-[10px] text-slate-600 block">START BRACKET</span>
                    <span className="font-bold text-emerald-400">{trimStart.toFixed(2)}s</span>
                  </div>
                  <button 
                    onClick={handleTogglePlayTrim}
                    className="p-3 bg-white text-black rounded-full hover:scale-105 active:scale-95 transition-transform"
                    title={isPlayingTrim ? "Pause Segment" : "Play Segment"}
                    id="play-trim-btn"
                  >
                    {isPlayingTrim ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                  </button>
                  <div className="text-right bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-850">
                    <span className="text-[10px] text-slate-600 block">END BRACKET</span>
                    <span className="font-bold text-emerald-400">{trimEnd.toFixed(2)}s</span>
                  </div>
                </div>
              </div>
            )}

            {/* Error messaging state */}
            {errorMsg && (
              <div className="absolute bottom-4 left-6 right-6 bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs p-3 rounded-lg flex items-center gap-2 z-20" id="editor-error-msg">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* RIGHT SIDE: Sidebar adjustments panel */}
          <aside className="w-full md:w-80 border-t md:border-t-0 md:border-l border-slate-850 bg-slate-900 overflow-y-auto px-6 py-5 flex flex-col justify-between" id="editor-controls-panel">
            <div className="space-y-6 flex-1">
              {isImage && (
                <>
                  {/* Basic Light controls */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-indigo-400" />
                      Adjustments
                    </h4>
                    
                    <div className="space-y-1.5 p-3.5 bg-slate-950/40 rounded-xl border border-slate-850">
                      <div className="flex justify-between text-xs text-slate-300">
                        <span>Brightness</span>
                        <span className="font-mono text-indigo-400 font-semibold">{brightness}%</span>
                      </div>
                      <input
                        type="range"
                        min="50"
                        max="150"
                        value={brightness}
                        onChange={(e) => setBrightness(Number(e.target.value))}
                        className="w-full accent-indigo-500 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                        id="brightness-slider"
                      />
                    </div>

                    <div className="space-y-1.5 p-3.5 bg-slate-950/40 rounded-xl border border-slate-850">
                      <div className="flex justify-between text-xs text-slate-300">
                        <span>Contrast</span>
                        <span className="font-mono text-indigo-400 font-semibold">{contrast}%</span>
                      </div>
                      <input
                        type="range"
                        min="50"
                        max="150"
                        value={contrast}
                        onChange={(e) => setContrast(Number(e.target.value))}
                        className="w-full accent-indigo-500 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                        id="contrast-slider"
                      />
                    </div>
                  </div>

                  {/* Orientation Rotating */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                      <RotateCw className="w-3.5 h-3.5 text-indigo-400" />
                      Orientation
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          const nextRot = ((rotation + 90) % 360) as 0 | 90 | 180 | 270;
                          setRotation(nextRot);
                        }}
                        className="flex-1 cursor-pointer flex items-center justify-center gap-2 rounded-xl text-xs font-semibold py-2 bg-slate-800 hover:bg-slate-700 text-white"
                        id="rotate-clockwise-btn"
                      >
                        <RotateCw className="w-3.5 h-3.5 text-indigo-400" />
                        Rotate 90°
                      </button>
                      <button
                        onClick={() => {
                          setRotation(0);
                          setBrightness(100);
                          setContrast(100);
                          setActiveFilter("none");
                          setCropLeft(0);
                          setCropRight(0);
                          setCropTop(0);
                          setCropBottom(0);
                        }}
                        className="p-2 bg-slate-950 border border-slate-800 hover:bg-slate-900 hover:border-slate-700 rounded-xl text-slate-400 hover:text-white"
                        title="Reset sliders"
                        id="reset-image-filters-btn"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Interactive Crops */}
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setIsCroppingOpen(!isCroppingOpen)}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-800 bg-slate-950/40 text-xs text-slate-300 font-semibold text-left"
                      id="crop-panel-trigger"
                    >
                      <span className="flex items-center gap-1.5">
                        <Crop className="w-3.5 h-3.5 text-indigo-400" />
                        Cropping Boundaries
                      </span>
                      <span className="text-[10px] bg-slate-800 text-slate-500 font-bold px-1.5 py-0.5 rounded uppercase">
                        {isCroppingOpen ? "Collapse" : "Expand"}
                      </span>
                    </button>

                    {isCroppingOpen && (
                      <div className="space-y-3 p-3.5 bg-slate-950/30 border border-slate-850 rounded-xl animate-fade-in" id="crop-presets-panel">
                        <div className="flex gap-1.5 overflow-x-auto pb-1">
                          <button 
                            type="button" 
                            onClick={() => applyCropPreset("1:1")}
                            className="bg-slate-800 text-[10px] text-slate-200 py-1 px-2 rounded hover:bg-slate-700"
                          >
                            1:1 Sq
                          </button>
                          <button 
                            type="button" 
                            onClick={() => applyCropPreset("16:9")}
                            className="bg-slate-800 text-[10px] text-slate-200 py-1 px-2 rounded hover:bg-slate-700"
                          >
                            16:9 Cin
                          </button>
                          <button 
                            type="button" 
                            onClick={() => applyCropPreset("4:3")}
                            className="bg-slate-800 text-[10px] text-slate-200 py-1 px-2 rounded hover:bg-slate-700"
                          >
                            4:3 Std
                          </button>
                          <button 
                            type="button" 
                            onClick={() => applyCropPreset("free")}
                            className="bg-slate-800 text-[10px] text-indigo-300 py-1 px-2 rounded hover:bg-slate-700"
                          >
                            Reset
                          </button>
                        </div>

                        <div className="space-y-2 text-[11px]">
                          <div>
                            <div className="flex justify-between text-slate-400">
                              <span>Left Cut</span>
                              <span>{cropLeft}%</span>
                            </div>
                            <input
                              type="range" min="0" max="45" value={cropLeft}
                              onChange={(e) => setCropLeft(Number(e.target.value))}
                              className="w-full accent-indigo-500 h-1 bg-slate-800 rounded"
                            />
                          </div>

                          <div>
                            <div className="flex justify-between text-slate-400">
                              <span>Right Cut</span>
                              <span>{cropRight}%</span>
                            </div>
                            <input
                              type="range" min="0" max="45" value={cropRight}
                              onChange={(e) => setCropRight(Number(e.target.value))}
                              className="w-full accent-indigo-500 h-1 bg-slate-800 rounded"
                            />
                          </div>

                          <div>
                            <div className="flex justify-between text-slate-400">
                              <span>Top Cut</span>
                              <span>{cropTop}%</span>
                            </div>
                            <input
                              type="range" min="0" max="45" value={cropTop}
                              onChange={(e) => setCropTop(Number(e.target.value))}
                              className="w-full accent-indigo-500 h-1 bg-slate-800 rounded"
                            />
                          </div>

                          <div>
                            <div className="flex justify-between text-slate-400">
                              <span>Bottom Cut</span>
                              <span>{cropBottom}%</span>
                            </div>
                            <input
                              type="range" min="0" max="45" value={cropBottom}
                              onChange={(e) => setCropBottom(Number(e.target.value))}
                              className="w-full accent-indigo-500 h-1 bg-slate-800 rounded"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Visual Filters list */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                      Visual Filters
                    </h4>
                    <div className="grid grid-cols-2 gap-2" id="filters-list-stage">
                      {filterPresets.map(f => (
                        <button
                          key={f.key}
                          onClick={() => setActiveFilter(f.key)}
                          className={`p-2.5 rounded-xl text-left text-[11px] font-semibold border transition-all truncate select-none ${
                            activeFilter === f.key
                              ? "border-indigo-500 bg-indigo-550/10 text-white"
                              : "border-slate-850 bg-slate-950/20 text-slate-400 hover:text-white hover:border-slate-700"
                          }`}
                          id={`filter-button-${f.key}`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {isAudio && (
                <>
                  {/* Trimming brackets controls */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-emerald-400" />
                      Trim Intervals
                    </h4>

                    {/* Bracket inputs */}
                    <div className="space-y-4 p-4 bg-slate-950/40 border border-slate-850 rounded-2xl">
                      
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-slate-300">
                          <span>Start Time</span>
                          <span className="font-mono text-emerald-400 font-bold">{trimStart.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max={audioDuration}
                          step="0.1"
                          value={trimStart}
                          onChange={(e) => handleTrimStartChange(Number(e.target.value))}
                          className="w-full accent-emerald-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                          id="trim-start-range"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-slate-300">
                          <span>End Time</span>
                          <span className="font-mono text-emerald-400 font-bold">{trimEnd.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max={audioDuration}
                          step="0.1"
                          value={trimEnd}
                          onChange={(e) => handleTrimEndChange(Number(e.target.value))}
                          className="w-full accent-emerald-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                          id="trim-end-range"
                        />
                      </div>

                      <div className="text-[10px] text-slate-500 font-mono flex items-center justify-between border-t border-slate-850/60 pt-2">
                        <span>Original: {audioDuration.toFixed(1)}s</span>
                        <span>Selection: <b className="text-emerald-400 font-bold">{(trimEnd - trimStart).toFixed(1)}s</b></span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* ACTION DOCK: Overwrite vs New File controls */}
            <div className="pt-4 border-t border-slate-850 bg-slate-900/40 flex flex-col gap-2 shrink-0" id="editor-action-dock">
              {isProcessing ? (
                <div className="flex items-center justify-center gap-3 py-3 text-xs font-mono tracking-wide text-indigo-400 font-bold bg-slate-950 rounded-xl border border-slate-850">
                  <span className="w-2.5 h-2.5 rounded-full border border-dashed border-indigo-500 animate-spin" />
                  PROCESSING EXPORT...
                </div>
              ) : (
                <>
                  <button
                    onClick={async () => {
                      if (isImage) await handleApplyImageEdits(true);
                      if (isAudio) await handleApplyAudioTrim(true);
                    }}
                    disabled={isProcessing}
                    className="cursor-pointer flex items-center justify-center gap-1.5 h-10 w-full bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold"
                    id="save-as-copy-btn"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Save as Edited Copy
                  </button>

                  <button
                    onClick={async () => {
                      if (isImage) await handleApplyImageEdits(false);
                      if (isAudio) await handleApplyAudioTrim(false);
                    }}
                    disabled={isProcessing}
                    className={`cursor-pointer flex items-center justify-center gap-1.5 h-11 w-full text-white font-bold rounded-xl text-xs ${accentClass}`}
                    id="overwrite-save-btn"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Overwrite Original File
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>

      </div>
    </div>
  );
}
