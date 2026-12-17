const DB_NAME = "tmd_release_room_media_v1";
const STORE_NAME = "media_blobs";

const activeObjectUrls = new Map<string, string>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalMediaBlob(key: string, blob: Blob): Promise<string> {
  const previous = activeObjectUrls.get(key);
  if (previous) {
    URL.revokeObjectURL(previous);
    activeObjectUrls.delete(key);
  }
  const objectUrl = URL.createObjectURL(blob);
  activeObjectUrls.set(key, objectUrl);

  const db = await openDb();
  if (!db) return objectUrl;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  return objectUrl;
}

export async function loadLocalMediaUrl(key: string): Promise<string | null> {
  const existing = activeObjectUrls.get(key);
  if (existing) return existing;

  const db = await openDb();
  if (!db) return null;

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  if (!blob) return null;
  const objectUrl = URL.createObjectURL(blob);
  activeObjectUrls.set(key, objectUrl);
  return objectUrl;
}

export async function deleteLocalMediaBlob(key: string): Promise<void> {
  const existing = activeObjectUrls.get(key);
  if (existing) {
    URL.revokeObjectURL(existing);
    activeObjectUrls.delete(key);
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface ProbedVideoInfo {
  durationSec: number | null;
  width: number;
  height: number;
  aspectLabel: string;
  posterDataUrl: string | null;
}

export function formatAspectFromDimensions(width: number, height: number): string {
  if (!width || !height || height <= 0) return "24 FPS · 16:9";
  const ratio = width / height;
  if (ratio >= 2.15) return "24 FPS · 2.39:1";
  if (ratio < 0.8) return "24 FPS · 9:16";
  if (ratio <= 1.45) return "24 FPS · 4:3";
  return "24 FPS · 16:9";
}

export function probeVideoSource(url: string, capturePoster = true): Promise<ProbedVideoInfo> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    if (!url.startsWith("blob:") && !url.startsWith("data:")) {
      video.crossOrigin = "anonymous";
    }

    let settled = false;
    const finish = (info: ProbedVideoInfo) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(info);
    };

    const timer = window.setTimeout(() => {
      finish({
        durationSec:
          Number.isFinite(video.duration) && video.duration > 0
            ? Math.round(video.duration)
            : null,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        aspectLabel: formatAspectFromDimensions(video.videoWidth, video.videoHeight),
        posterDataUrl: null,
      });
    }, 6500);

    const captureFrame = (): string | null => {
      if (!capturePoster || !video.videoWidth || !video.videoHeight) return null;
      try {
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
        const w = Math.max(1, Math.round(video.videoWidth * scale));
        const h = Math.max(1, Math.round(video.videoHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(video, 0, 0, w, h);
        return canvas.toDataURL("image/jpeg", 0.86);
      } catch {
        return null;
      }
    };

    video.addEventListener("loadedmetadata", () => {
      const durationSec =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.round(video.duration)
          : null;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      const aspectLabel = formatAspectFromDimensions(width, height);

      if (!capturePoster || !width || !height) {
        finish({ durationSec, width, height, aspectLabel, posterDataUrl: null });
        return;
      }

      const targetSeek =
        durationSec && durationSec > 2 ? Math.min(3, Math.max(0.4, durationSec * 0.14)) : 0.25;
      try {
        video.currentTime = targetSeek;
      } catch {
        finish({ durationSec, width, height, aspectLabel, posterDataUrl: null });
      }
    });

    video.addEventListener("seeked", () => {
      const durationSec =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.round(video.duration)
          : null;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      finish({
        durationSec,
        width,
        height,
        aspectLabel: formatAspectFromDimensions(width, height),
        posterDataUrl: captureFrame(),
      });
    });

    video.addEventListener("error", () => {
      finish({
        durationSec: null,
        width: 0,
        height: 0,
        aspectLabel: "24 FPS · 16:9",
        posterDataUrl: null,
      });
    });

    video.src = url;
  });
}
