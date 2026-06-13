/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Procedurally generates a beautiful deterministic thumbnail/cover based on file name and properties.
 * Useful as a primary visual fallback or custom artwork for audio, documents, and unsupported types.
 */
function createProceduralIcon(name: string, type: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Deterministic seed based on name hash
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }

  // Pick high-quality premium hues
  const hue1 = Math.abs(hash % 360);
  const hue2 = (hue1 + 60) % 360;

  // Create gradient
  const grad = ctx.createLinearGradient(0, 0, 320, 320);
  grad.addColorStop(0, `hsl(${hue1}, 75%, 25%)`);
  grad.addColorStop(1, `hsl(${hue2}, 85%, 15%)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 320, 320);

  // Add background grid patterns
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  for (let i = 20; i < 320; i += 30) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 320);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(320, i);
    ctx.stroke();
  }

  // Draw modern decorative shape or circle overlay
  ctx.beginPath();
  ctx.arc(160, 160, 64, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
  ctx.fill();

  // Draw type text and abbreviated name
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.font = "bold 24px 'Space Grotesk', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let abbreviation = name.substring(0, 10).toUpperCase();
  if (name.length > 10) abbreviation += "...";

  let label = "FILE";
  if (type.startsWith("audio/")) {
    label = "AUDIO";
  } else if (type.startsWith("video/")) {
    label = "VIDEO";
  } else if (type.startsWith("image/")) {
    label = "IMAGE";
  } else if (type.includes("pdf")) {
    label = "PDF";
  } else if (type.includes("text") || type.includes("document")) {
    label = "DOC";
  }

  // Draw visual "music waveform" or "disc sketch" if audio
  if (type.startsWith("audio/")) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    for (let i = 0; i < 9; i++) {
      const x = 110 + i * 12;
      const h = 20 + Math.abs(Math.sin(i * 1.5 + hash)) * 40;
      ctx.beginPath();
      ctx.moveTo(x, 160 - h / 2);
      ctx.lineTo(x, 160 + h / 2);
      ctx.stroke();
    }
  } else {
    // Draw initial letters
    ctx.font = "bold 56px 'Space Grotesk', system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    const initials = name.split(/[._\s-]/).filter(Boolean).map(s => s[0]).join("").substring(0, 2).toUpperCase() || "FL";
    ctx.fillText(initials, 160, 150);
  }

  // Type label at the bottom
  ctx.font = "bold 11px 'JetBrains Mono', monospace";
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.fillText(label, 160, 240);

  ctx.font = "12px 'Inter', sans-serif";
  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  const truncated = name.length > 22 ? name.substring(0, 20) + "..." : name;
  ctx.fillText(truncated, 160, 270);

  return canvas.toDataURL("image/jpeg", 0.75);
}

/**
 * Analyzes uploaded media files dynamically in-browser to obtain thumbnails and metadata.
 */
export async function generateThumbnail(file: File): Promise<{ thumbnail?: string; duration?: number; resolution?: string }> {
  const type = file.type;

  // 1. Image Thumbnails (Canvas rescale)
  if (type.startsWith("image/")) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const resolutionStr = `${img.naturalWidth || img.width}x${img.naturalHeight || img.height}`;
          const maxDim = 320;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve({ thumbnail: createProceduralIcon(file.name, type), resolution: resolutionStr });
            return;
          }

          ctx.drawImage(img, 0, 0, w, h);
          try {
            const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
            resolve({ thumbnail: dataUrl, resolution: resolutionStr });
          } catch {
            resolve({ thumbnail: createProceduralIcon(file.name, type), resolution: resolutionStr });
          }
        };
        img.onerror = () => {
          resolve({ thumbnail: createProceduralIcon(file.name, type) });
        };
        img.src = e.target?.result as string;
      };
      reader.onerror = () => {
        resolve({ thumbnail: createProceduralIcon(file.name, type) });
      };
      reader.readAsDataURL(file);
    });
  }

  // 2. Video Thumbnails & Duration using Video element
  if (type.startsWith("video/")) {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      const videoUrl = URL.createObjectURL(file);
      video.src = videoUrl;
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;

      const cleanUp = () => {
        URL.revokeObjectURL(videoUrl);
        video.onerror = null;
        video.onloadeddata = null;
        video.onseeked = null;
      };

      video.onerror = () => {
        cleanUp();
        resolve({ thumbnail: createProceduralIcon(file.name, type) });
      };

      video.onloadedmetadata = () => {
        const duration = video.duration || 0;
        const resolutionStr = `${video.videoWidth}x${video.videoHeight}`;
        
        // Seek to 1s mark (or midpoint if shorter than 1s)
        video.currentTime = duration > 1 ? 1 : duration / 2;

        video.onseeked = () => {
          const canvas = document.createElement("canvas");
          canvas.width = 320;
          
          // Maintain aspect ratio
          const videoAspect = video.videoWidth / video.videoHeight || 16 / 9;
          canvas.height = Math.round(320 / videoAspect);

          const ctx = canvas.getContext("2d");
          if (!ctx) {
            cleanUp();
            resolve({ thumbnail: createProceduralIcon(file.name, type), duration, resolution: resolutionStr });
            return;
          }

          try {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
            cleanUp();
            resolve({ thumbnail: dataUrl, duration, resolution: resolutionStr });
          } catch {
            cleanUp();
            resolve({ thumbnail: createProceduralIcon(file.name, type), duration, resolution: resolutionStr });
          }
        };
      };
    });
  }

  // 3. Audio Duration calculation using simple HTMLAudioElement and procedural visual cover
  if (type.startsWith("audio/")) {
    return new Promise((resolve) => {
      const audio = new Audio();
      const audioUrl = URL.createObjectURL(file);
      audio.src = audioUrl;

      const cleanUp = () => {
        URL.revokeObjectURL(audioUrl);
        audio.onerror = null;
        audio.onloadedmetadata = null;
      };

      audio.onerror = () => {
        cleanUp();
        resolve({ thumbnail: createProceduralIcon(file.name, type) });
      };

      audio.onloadedmetadata = () => {
        const duration = audio.duration || 0;
        cleanUp();
        resolve({ thumbnail: createProceduralIcon(file.name, type), duration });
      };
    });
  }

  // 4. Default Procedural Covers for docs and other binaries
  return {
    thumbnail: createProceduralIcon(file.name, type)
  };
}

/**
 * Creates a synthetic welcome track in WAV format using Web Audio API offline renderer.
 * Allows the media player to have an out-of-the-box playable song.
 */
export async function generateSyntheticSound(): Promise<Blob> {
  const sampleRate = 44100;
  const duration = 4.0; // 4 seconds welcome ambient chime
  const numSamples = sampleRate * duration;
  
  // Create an offline context
  const offlineCtx = new OfflineAudioContext(1, numSamples, sampleRate);

  // Simple synthesised note progression (pentatonic chime)
  const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
  const noteDuration = duration / notes.length;

  notes.forEach((freq, index) => {
    const osc = offlineCtx.createOscillator();
    const gainNode = offlineCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, index * noteDuration);

    // Warm frequency envelope
    gainNode.gain.setValueAtTime(0, index * noteDuration);
    gainNode.gain.linearRampToValueAtTime(0.3, index * noteDuration + 0.1);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, (index + 1) * noteDuration - 0.05);

    osc.connect(gainNode);
    gainNode.connect(offlineCtx.destination);

    osc.start(index * noteDuration);
    osc.stop((index + 1) * noteDuration);
  });

  const audioBuffer = await offlineCtx.startRendering();

  // Convert AudioBuffer to WAV audio format
  const buffer = audioBuffer.getChannelData(0);
  const wavBytes = createWavFile(buffer, sampleRate);
  return new Blob([wavBytes], { type: "audio/wav" });
}

export function createWavFile(samples: Float32Array, sampleRate: number): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  /* RIFF identifier */
  writeString(view, 0, "RIFF");
  /* file length */
  view.setUint32(4, 36 + samples.length * 2, true);
  /* RIFF type */
  writeString(view, 8, "WAVE");
  /* format chunk identifier */
  writeString(view, 12, "fmt ");
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (raw) */
  view.setUint16(20, 1, true);
  /* channel count */
  view.setUint16(22, 1, true);
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */
  view.setUint32(28, sampleRate * 2, true);
  /* block align (channel count * bytes per sample) */
  view.setUint16(32, 2, true);
  /* bits per sample */
  view.setUint16(34, 16, true);
  /* data chunk identifier */
  writeString(view, 36, "data");
  /* data chunk length */
  view.setUint32(40, samples.length * 2, true);

  // Write PCM audio samples (quantise float values to 16-bit signed integers)
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Uint8Array(buffer);
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}
