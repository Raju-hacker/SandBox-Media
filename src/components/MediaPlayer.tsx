/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { 
  Play, Pause, SkipForward, SkipBack, Volume2, VolumeX, Maximize2, 
  ChevronDown, Minimize2, ZoomIn, ZoomOut, RotateCw, X, Sliders, 
  Repeat, Shuffle, HelpCircle, Laptop, Settings, ChevronLeft, ChevronRight, FileText,
  Music, Film
} from "lucide-react";
import { MediaItem } from "../services/db";
import { formatBytes } from "./Dashboard";

interface MediaPlayerProps {
  activeItem: MediaItem | null;
  queue: MediaItem[];
  onPlayNext: () => void;
  onPlayPrev: () => void;
  onClose: () => void;
  accentClass: string;
}

export default function MediaPlayer({
  activeItem,
  queue,
  onPlayNext,
  onPlayPrev,
  onClose,
  accentClass
}: MediaPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  // Video/Audio Player elements
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Image zoom/rotation
  const [imageZoom, setImageZoom] = useState(1.0);
  const [imageRotation, setImageRotation] = useState(0);

  // subtitle/CC state
  const [subtitles, setSubtitles] = useState<string | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);

  // Procedural and highly realistic audio spectrum simulation to guarantee 100% audio compatibility
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setImageZoom(1.0);
    setImageRotation(0);
    setSubtitles(null);

    // Setup media hooks
    if (mediaRef.current) {
      mediaRef.current.playbackRate = speed;
      mediaRef.current.volume = volume;
      mediaRef.current.muted = isMuted;
    }
  }, [activeItem]);

  // Simulated visualizer setup when playing audio (absolutely safe fallback)
  useEffect(() => {
    if (!canvasRef.current || !activeItem || !activeItem.type.startsWith("audio/")) {
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let isDrawing = true;
    let animationFrameId: number;

    const numBars = 32;
    // Pre-calculated characteristics for each spectrum bar
    const barSpeeds = Array.from({ length: numBars }, () => Math.random() * 0.005 + 0.002);
    const waveFrequencies = Array.from({ length: numBars }, () => Math.random() * 0.4 + 0.1);

    const draw = () => {
      if (!isDrawing) return;
      animationFrameId = requestAnimationFrame(draw);

      // Draw dark background slate
      ctx.fillStyle = "rgba(15, 23, 42, 0.4)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const time = performance.now();
      const barWidth = canvas.width / numBars;
      let x = 0;

      for (let i = 0; i < numBars; i++) {
        let barHeight = 2; // Idle min height

        if (isPlaying) {
          // Combination of different sine wave phases to simulate authentic music frequencies
          const wave1 = Math.sin(time * barSpeeds[i] * 1.5 + i * waveFrequencies[i]);
          const wave2 = Math.cos(time * barSpeeds[(i + 7) % numBars] * 0.8 - i * waveFrequencies[(i + 3) % numBars]);
          const wave3 = Math.sin(time * 0.008 + i * 0.6);

          let val = (wave1 + wave2 + wave3) / 3;
          // Normalize and add safe random treble jitter for organic sound spectrum aesthetics
          val = Math.abs(val) * 0.8 + Math.random() * 0.2;

          // Shape the curve so center/low frequencies (bass) are visually larger
          const taper = Math.sin((i / numBars) * Math.PI);
          barHeight = val * (canvas.height - 12) * taper + 4;
        } else {
          // Soft slow ambient wave when idle
          barHeight = Math.sin(time * 0.0012 + i * 0.3) * 1.5 + 3;
        }

        // Gradient coloring with indigo-to-emerald styling
        const grad = ctx.createLinearGradient(0, canvas.height, 0, 0);
        grad.addColorStop(0, "rgba(99, 102, 241, 0.2)"); // Indigo depth
        grad.addColorStop(1, "rgba(16, 185, 129, 0.85)"); // Emerald peaks
        ctx.fillStyle = grad;

        // Draw smoothed bar segments
        ctx.fillRect(x, canvas.height - barHeight, barWidth - 3, barHeight);
        x += barWidth;
      }
    };

    draw();

    return () => {
      isDrawing = false;
      cancelAnimationFrame(animationFrameId);
    };
  }, [activeItem, isPlaying]);

  if (!activeItem) return null;

  const isVideo = activeItem.type.startsWith("video/");
  const isAudio = activeItem.type.startsWith("audio/");
  const isImage = activeItem.type.startsWith("image/");
  const isDoc = !isVideo && !isAudio && !isImage;

  // Sync play event
  const togglePlay = () => {
    if (!mediaRef.current) return;

    if (isPlaying) {
      mediaRef.current.pause();
    } else {
      mediaRef.current.play().catch(e => console.warn("Failed to play local stream:", e));
    }
  };

  const handleTimeUpdate = () => {
    if (mediaRef.current) {
      setCurrentTime(mediaRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (mediaRef.current) {
      setDuration(mediaRef.current.duration);
    }
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (mediaRef.current) {
      mediaRef.current.currentTime = time;
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    setIsMuted(val === 0);
    if (mediaRef.current) {
      mediaRef.current.volume = val;
      mediaRef.current.muted = val === 0;
    }
  };

  const handleSpeedChange = (val: number) => {
    setSpeed(val);
    setShowConfig(false);
    if (mediaRef.current) {
      mediaRef.current.playbackRate = val;
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    if (isRepeat) {
      if (mediaRef.current) {
        mediaRef.current.currentTime = 0;
        mediaRef.current.play();
        setIsPlaying(true);
      }
    } else {
      onPlayNext();
    }
  };

  const toggleMute = () => {
    setIsMuted(!isMuted);
    if (mediaRef.current) {
      mediaRef.current.muted = !isMuted;
    }
  };

  const triggerFullscreen = () => {
    const playPanel = document.getElementById("media-screen-wrapper");
    if (!playPanel) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      playPanel.requestFullscreen().catch(err => {
        console.warn("Could not trigger Fullscreen frame:", err);
      });
    }
  };

  const triggerPictureInPicture = async () => {
    const media = mediaRef.current;
    if (media && isVideo && "requestPictureInPicture" in HTMLVideoElement.prototype) {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else {
          await (media as HTMLVideoElement).requestPictureInPicture();
        }
      } catch (err) {
        console.warn("PiP failed:", err);
      }
    }
  };

  // Convert timeline decimals to clean timestamps
  const formatTimeText = (seconds: number) => {
    if (isNaN(seconds) || seconds === Infinity) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Subtitle/Caption processing (loading VTT from file)
  const handleLoadSubtitle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      setSubtitles(text);
      
      // Inject text track dynamically
      if (mediaRef.current && isVideo) {
        // Clear previous tracks
        const video = mediaRef.current as HTMLVideoElement;
        const tracks = video.querySelectorAll("track");
        tracks.forEach(tr => tr.remove());

        const trackBlob = new Blob([text], { type: "text/vtt" });
        const trackUrl = URL.createObjectURL(trackBlob);

        const trackEl = document.createElement("track");
        trackEl.kind = "subtitles";
        trackEl.label = "Custom Subtitles";
        trackEl.srclang = "en";
        trackEl.src = trackUrl;
        trackEl.default = true;

        video.appendChild(trackEl);
        // Force cue tracks update
        const textTrackList = video.textTracks;
        if (textTrackList.length > 0) {
          textTrackList[0].mode = "showing";
        }
      }
    };
    reader.readAsText(file);
  };

  const [objectUrl, setObjectUrl] = useState<string>("");

  useEffect(() => {
    if (!activeItem || !activeItem.blob) {
      setObjectUrl("");
      return;
    }
    const url = URL.createObjectURL(activeItem.blob);
    setObjectUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [activeItem]);

  // Handle explicit loading and autoplay when objectUrl is set
  useEffect(() => {
    if (mediaRef.current && objectUrl) {
      mediaRef.current.load();
      mediaRef.current.play()
        .then(() => {
          setIsPlaying(true);
        })
        .catch(err => {
          console.warn("Playback autoplay blocked or failed:", err);
          setIsPlaying(false);
        });
    }
  }, [objectUrl]);

  // Revoke ObjectUrl after swap
  const cleanObjectUrlOnEnded = () => {
    // Managed automatically by state effect cleanup
  };

  return (
    <div 
      className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-lg flex items-center justify-center p-4 md:p-8" 
      id="media-player-root"
    >
      
      {/* Outer Floating Card structure */}
      <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col h-[85vh] md:h-[80vh]" id="media-viewport-card">
        
        {/* Top Control Rail info bar */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-800 bg-slate-950/50" id="player-top-rail">
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-indigo-400 block font-bold tracking-wider uppercase">
              {activeItem.type} • {formatBytes(activeItem.size)}
            </span>
            <h1 className="text-sm font-bold text-slate-100 truncate mt-0.5" title={activeItem.name}>
              {activeItem.name}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Queue Counter indicator */}
            <span className="text-[10px] font-mono text-slate-500 bg-slate-900 border border-slate-800 px-2 py-1 rounded-lg">
              QUEUE POSITION: {queue.findIndex(m => m.id === activeItem.id) + 1} / {queue.length}
            </span>

            <button
              onClick={() => {
                cleanObjectUrlOnEnded();
                onClose();
              }}
              className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-all cursor-pointer"
              id="close-player-btn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Central Display Canvas Workspace */}
        <div 
          className="flex-1 bg-slate-950 flex items-center justify-center relative overflow-hidden text-slate-200" 
          id="media-screen-wrapper"
        >
          {/* Animated Ambient background lights */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[350px] bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />

          {/* Render 1: Videos elements */}
          {isVideo && (
            <video
              ref={mediaRef as React.RefObject<HTMLVideoElement>}
              src={objectUrl || undefined}
              onClick={togglePlay}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={handleEnded}
              className="w-full h-full object-contain"
              playsInline
              id="video-player-frame"
            />
          )}

          {/* Render 2: Audios elements */}
          {isAudio && (
            <div className="flex flex-col items-center justify-center p-8 space-y-6 text-center z-10 w-full" id="audio-player-workspace">
              <audio
                ref={mediaRef as React.RefObject<HTMLAudioElement>}
                src={objectUrl || undefined}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={handleEnded}
                id="audio-source-hook"
              />

              {/* Glowing Rotating Disc */}
              <div className="relative w-40 h-40 flex items-center justify-center shrink-0">
                <div 
                  className={`absolute inset-0 rounded-full border-4 border-dashed border-slate-800 transition-transform bg-slate-900 ${
                    isPlaying ? "animate-spin-slow duration-[12000ms]" : ""
                  }`}
                  style={{ animationPlayState: isPlaying ? "running" : "paused" }}
                />
                
                {/* Simulated disk cover art */}
                <div className="relative w-32 h-32 rounded-full overflow-hidden border-2 border-slate-700/50 shadow-inner flex items-center justify-center bg-gradient-to-br from-indigo-950 via-slate-900 to-emerald-950">
                  {activeItem.thumbnail ? (
                    <img 
                      src={activeItem.thumbnail} 
                      alt="" 
                      className="w-full h-full object-cover rounded-full" 
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Music className="w-12 h-12 text-slate-500" />
                  )}
                  {/* CD vinyl hole marker */}
                  <div className="w-5 h-5 bg-slate-950 rounded-full border border-slate-800 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 shadow-inner" />
                </div>
              </div>

              {/* Dynamic canvas visualizer waves */}
              <div className="w-full max-w-sm h-14 rounded-xl overflow-hidden border border-slate-850 bg-slate-950/60 p-0.5 shadow-inner">
                <canvas 
                  ref={canvasRef} 
                  className="w-full h-full rounded-lg" 
                  width={340} 
                  height={50} 
                />
              </div>
            </div>
          )}

          {/* Render 3: Image static Lightbox */}
          {isImage && (
            <div className="relative w-full h-full flex items-center justify-center p-4 z-10" id="image-lightbox-wrapper">
              <img
                src={objectUrl || undefined}
                alt=""
                referrerPolicy="no-referrer"
                style={{ 
                  transform: `scale(${imageZoom}) rotate(${imageRotation}deg)`,
                  transition: "transform 0.15s ease-out" 
                }}
                className="max-w-full max-h-full object-contain select-none"
                id="lightbox-image-target"
              />

              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/80 border border-slate-800 py-1.5 px-3 rounded-xl flex items-center gap-3 backdrop-blur-md text-slate-300">
                <button
                  onClick={() => setImageZoom(z => Math.max(0.5, z - 0.25))}
                  className="p-1 hover:text-white"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono font-bold w-12 text-center">{Math.round(imageZoom * 100)}%</span>
                <button
                  onClick={() => setImageZoom(z => Math.min(3.0, z + 0.25))}
                  className="p-1 hover:text-white"
                  title="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <div className="w-px h-4 bg-slate-800" />
                <button
                  onClick={() => setImageRotation(r => (r + 90) % 360)}
                  className="p-1 hover:text-white"
                  title="Rotate Right"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Render 4: Binary Sandbox fallback (Documents, PDF, CSV, sheets) */}
          {isDoc && (
            <div className="flex flex-col items-center justify-center p-8 space-y-4 text-center max-w-sm z-10" id="doc-viewer-fallback">
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl text-slate-500">
                <FileText className="w-12 h-12 text-amber-500" />
              </div>
              <h2 className="text-sm font-bold text-white">{activeItem.name}</h2>
              <p className="text-slate-400 text-xs leading-relaxed">
                Offline Document format sandboxed. You can download this file directly to open it locally inside external viewers.
              </p>
              <a 
                href={objectUrl} 
                download={activeItem.name}
                className={`cursor-pointer inline-flex items-center gap-2 px-4 py-2 mt-2 rounded-xl text-xs font-semibold text-white ${accentClass}`}
              >
                Download Document
              </a>
            </div>
          )}
        </div>

        {/* Bottom player layout & Seek bars control dashboard */}
        <div className="p-4 md:p-6 bg-slate-950/70 border-t border-slate-800 space-y-4" id="player-controls-sandbox">
          
          {/* Progress Seek timeline */}
          {(isVideo || isAudio) && (
            <div className="flex items-center gap-3" id="timeline-slider">
              <span className="text-xs font-mono text-slate-500 w-10 text-left">
                {formatTimeText(currentTime)}
              </span>

              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={currentTime}
                onChange={handleScrub}
                className="flex-1 accent-indigo-500 h-1 bg-slate-800 hover:h-1.5 rounded-full appearance-none cursor-pointer"
                id="timeline-progress-bar"
              />

              <span className="text-xs font-mono text-slate-500 w-10 text-right">
                {formatTimeText(duration)}
              </span>
            </div>
          )}

          {/* Primary control button row */}
          <div className="flex flex-wrap items-center justify-between gap-4" id="control-panel-dashboard">
            
            <div className="flex items-center gap-1">
              <button
                disabled={queue.length <= 1}
                onClick={onPlayPrev}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-900 rounded-xl transition-all disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                title="Previous Clip"
                id="play-prev-btn"
              >
                <SkipBack className="w-4 h-4 text-slate-300" />
              </button>

              {(isVideo || isAudio) ? (
                <button
                  onClick={togglePlay}
                  className="p-3.5 bg-indigo-500 hover:bg-indigo-600 hover:scale-105 text-white rounded-full transition-all flex items-center justify-center shrink-0 cursor-pointer border border-indigo-400/20"
                  title={isPlaying ? "Pause Session" : "Start Playback"}
                  id="play-pause-toggle"
                >
                  {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                </button>
              ) : (
                /* Simple lightbox previous/next slider if image */
                <div className="w-11" />
              )}

              <button
                disabled={queue.length <= 1}
                onClick={onPlayNext}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-900 rounded-xl transition-all disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                title="Next Clip"
                id="play-next-btn"
              >
                <SkipForward className="w-4 h-4 text-slate-300" />
              </button>
            </div>

            {/* Custom options toggler */}
            <div className="flex items-center gap-4 text-slate-400 text-xs font-mono">
              <button
                onClick={() => setIsRepeat(!isRepeat)}
                className={`p-2 rounded-xl transition-colors ${isRepeat ? "text-indigo-400 bg-indigo-500/10 font-bold" : "hover:text-white"}`}
                title="Repeat loop on finished"
                id="loop-toggle-btn"
              >
                <Repeat className="w-4 h-4" />
              </button>
              
              {/* Volume Sound controls */}
              {(isVideo || isAudio) && (
                <div className="flex items-center gap-2 group/vol" id="volume-fader">
                  <button onClick={toggleMute} className="p-1 hover:text-white" id="mute-unmute-btn">
                    {isMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-slate-300" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    className="w-16 accent-indigo-500 h-1 bg-slate-800 rounded-full appearance-none cursor-pointer hover:h-1.5 transition-all"
                    title="Volume adjusting bar"
                    id="volume-slider-bar"
                  />
                </div>
              )}

              {/* Advanced controls speed selector */}
              {(isVideo || isAudio) && (
                <div className="relative" id="playback-speed-fader">
                  <button
                    onClick={() => setShowConfig(!showConfig)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-900/40 font-semibold cursor-pointer"
                    id="player-config-toggle"
                  >
                    <span>{speed.toFixed(1)}x</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>

                  {showConfig && (
                    <div className="absolute bottom-10 right-0 z-20 bg-slate-900 border border-slate-800 p-2 rounded-xl shadow-2xl space-y-1 w-28 text-left animate-fade-in" id="player-speed-picker">
                      <span className="text-[9px] font-mono font-bold text-slate-500 block px-1 pb-1">SPEED RATE</span>
                      {[0.5, 1.0, 1.25, 1.5, 2.0].map(s => (
                        <button
                          key={s}
                          onClick={() => handleSpeedChange(s)}
                          className={`w-full text-left p-1 rounded hover:bg-slate-800 transition-colors ${speed === s ? "text-indigo-400 font-bold" : "text-slate-300"}`}
                          id={`speed-option-${s}`}
                        >
                          {s === 1.0 ? "Normal (1x)" : `${s}x`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Subtitles local upload loader track (Only for Movies) */}
              {isVideo && (
                <div id="subtitles-file-loader">
                  <button
                    onClick={() => subtitleInputRef.current?.click()}
                    className={`flex items-center gap-1.25 px-2.5 py-1.5 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-900/40 text-[10px] uppercase font-bold tracking-wider ${subtitles ? "text-indigo-400 border-indigo-400/35" : "text-slate-400"}`}
                    id="trigger-sub-upload"
                  >
                    CC Track
                  </button>
                  <input
                    type="file"
                    accept=".vtt,.srt"
                    ref={subtitleInputRef}
                    onChange={handleLoadSubtitle}
                    className="hidden"
                  />
                </div>
              )}

              {/* Video Specific: picture-in-picture & Fullscreen */}
              {isVideo && (
                <>
                  <button
                    onClick={triggerPictureInPicture}
                    className="p-2 hover:text-white rounded-lg hover:bg-slate-900 cursor-pointer"
                    title="Floating Mini-Player (Picture in Picture)"
                    id="pip-video-btn"
                  >
                    <Laptop className="w-4 h-4 text-slate-300" />
                  </button>
                  <button
                    onClick={triggerFullscreen}
                    className="p-2 hover:text-white rounded-lg hover:bg-slate-900 cursor-pointer"
                    title="Fullscreen Theatre View"
                    id="fs-video-btn"
                  >
                    <Maximize2 className="w-4 h-4 text-slate-300" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
