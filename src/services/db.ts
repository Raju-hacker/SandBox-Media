/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface MediaItem {
  id: string;
  name: string;
  type: string; // mime-type
  size: number; // bytes
  blob: Blob;
  addedAt: string;
  favourite: boolean;
  lastPlayedAt?: string;
  tags: string[];
  playlistIds: string[];
  thumbnail?: string; // Base64 data URL
  duration?: number; // in seconds
  folderPath?: string; // e.g. "/Music" or "/"
  category?: string; // e.g. "Photos", "Videos", "Audio", "Documents"
  resolution?: string; // e.g. "1920x1080"
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  mediaIds: string[];
}

export interface LibraryStats {
  totalCount: number;
  totalSize: number;
  byType: {
    video: { count: number; size: number };
    audio: { count: number; size: number };
    image: { count: number; size: number };
    document: { count: number; size: number };
    other: { count: number; size: number };
  };
  usedBytes: number;
  quotaBytes: number;
}

const DB_NAME = "LocalMediaLibraryDB";
const DB_VERSION = 1;

export function initDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = request.result;

      // Media store
      if (!db.objectStoreNames.contains("media")) {
        const mediaStore = db.createObjectStore("media", { keyPath: "id" });
        mediaStore.createIndex("type", "type", { unique: false });
        mediaStore.createIndex("addedAt", "addedAt", { unique: false });
        mediaStore.createIndex("favourite", "favourite", { unique: false });
        mediaStore.createIndex("tags", "tags", { unique: false, multiEntry: true });
        mediaStore.createIndex("folderPath", "folderPath", { unique: false });
      }

      // Playlists store
      if (!db.objectStoreNames.contains("playlists")) {
        db.createObjectStore("playlists", { keyPath: "id" });
      }

      // Settings store (key value)
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings");
      }
    };
  });
}

// Media operations
export async function saveMediaItem(item: MediaItem): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("media", "readwrite");
    const store = transaction.objectStore("media");
    const request = store.put(item);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function getAllMediaItems(): Promise<MediaItem[]> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("media", "readonly");
    const store = transaction.objectStore("media");
    const request = store.getAll();

    request.onsuccess = () => {
      // Sort by addedAt descending by default
      const items = request.result as MediaItem[];
      items.sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());
      resolve(items);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function getMediaItem(id: string): Promise<MediaItem | undefined> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("media", "readonly");
    const store = transaction.objectStore("media");
    const request = store.get(id);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function deleteMediaItem(id: string): Promise<void> {
  const db = await initDB();
  
  // Also clean up from playlists
  const playlists = await getPlaylists();
  for (const playlist of playlists) {
    if (playlist.mediaIds.includes(id)) {
      playlist.mediaIds = playlist.mediaIds.filter(mId => mId !== id);
      await savePlaylist(playlist);
    }
  }

  return new Promise((resolve, reject) => {
    const transaction = db.transaction("media", "readwrite");
    const store = transaction.objectStore("media");
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// Playlists operations
export async function savePlaylist(playlist: Playlist): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("playlists", "readwrite");
    const store = transaction.objectStore("playlists");
    const request = store.put(playlist);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function getPlaylists(): Promise<Playlist[]> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("playlists", "readonly");
    const store = transaction.objectStore("playlists");
    const request = store.getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function deletePlaylist(id: string): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("playlists", "readwrite");
    const store = transaction.objectStore("playlists");
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// Settings operations
export async function getSetting<T>(key: string, defaultValue: T): Promise<T> {
  const db = await initDB();
  return new Promise((resolve) => {
    const transaction = db.transaction("settings", "readonly");
    const store = transaction.objectStore("settings");
    const request = store.get(key);

    request.onsuccess = () => {
      if (request.result === undefined) {
        resolve(defaultValue);
      } else {
        resolve(request.result);
      }
    };
    request.onerror = () => resolve(defaultValue);
  });
}

export async function saveSetting(key: string, value: any): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("settings", "readwrite");
    const store = transaction.objectStore("settings");
    const request = store.put(value, key);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function getStorageStats(items: MediaItem[]): Promise<LibraryStats> {
  let videoCount = 0, videoSize = 0;
  let audioCount = 0, audioSize = 0;
  let imageCount = 0, imageSize = 0;
  let docCount = 0, docSize = 0;
  let otherCount = 0, otherSize = 0;
  let totalSize = 0;

  for (const item of items) {
    totalSize += item.size;
    const lowerType = item.type.toLowerCase();
    if (lowerType.startsWith("video/")) {
      videoCount++;
      videoSize += item.size;
    } else if (lowerType.startsWith("audio/")) {
      audioCount++;
      audioSize += item.size;
    } else if (lowerType.startsWith("image/")) {
      imageCount++;
      imageSize += item.size;
    } else if (
      lowerType.startsWith("application/pdf") ||
      lowerType.includes("document") ||
      lowerType.includes("text/") ||
      lowerType.includes("sheet") ||
      lowerType.includes("presentation")
    ) {
      docCount++;
      docSize += item.size;
    } else {
      otherCount++;
      otherSize += item.size;
    }
  }

  let quotaBytes = 5 * 1024 * 1024 * 1024; // 5GB fallback
  let usedBytes = totalSize;

  if (navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      if (estimate.quota !== undefined) quotaBytes = estimate.quota;
      if (estimate.usage !== undefined) usedBytes = estimate.usage;
    } catch (e) {
      console.warn("Could not retrieve storage estimate:", e);
    }
  }

  return {
    totalCount: items.length,
    totalSize,
    byType: {
      video: { count: videoCount, size: videoSize },
      audio: { count: audioCount, size: audioSize },
      image: { count: imageCount, size: imageSize },
      document: { count: docCount, size: docSize },
      other: { count: otherCount, size: otherSize }
    },
    usedBytes,
    quotaBytes
  };
}

export async function clearAllDatabase(): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["media", "playlists", "settings"], "readwrite");
    
    transaction.objectStore("media").clear();
    transaction.objectStore("playlists").clear();
    transaction.objectStore("settings").clear();

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}
