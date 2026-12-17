export interface YouTubeChapter {
  timeSec: number;
  title: string;
}

export interface YouTubeWatchMetadata {
  videoId: string;
  title?: string;
  author?: string;
  durationSec?: number;
  description?: string;
  publishDate?: string;
  category?: string;
  keywords?: string[];
  width?: number;
  height?: number;
  thumbnailUrl?: string;
  chapters: YouTubeChapter[];
  metadataLoaded: boolean;
  source: "youtube-watch" | "oembed";
}

function extractBalancedJson(html: string, markers: string[]): Record<string, unknown> | null {
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const start = html.indexOf("{", idx);
    if (start === -1) continue;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
      } else {
        if (ch === '"') inStr = true;
        else if (ch === "{") depth++;
        else if (ch === "}") {
          depth--;
          if (depth === 0) {
            try {
              return JSON.parse(html.slice(start, i + 1)) as Record<string, unknown>;
            } catch {
              break;
            }
          }
        }
      }
    }
  }
  return null;
}

function findObjectsByKey(
  node: unknown,
  targetKey: string,
  out: Record<string, unknown>[] = []
): Record<string, unknown>[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) findObjectsByKey(item, targetKey, out);
    return out;
  }
  const rec = node as Record<string, unknown>;
  if (targetKey in rec && rec[targetKey] && typeof rec[targetKey] === "object") {
    out.push(rec[targetKey] as Record<string, unknown>);
  }
  for (const val of Object.values(rec)) {
    findObjectsByKey(val, targetKey, out);
  }
  return out;
}

function readYtText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const rec = node as Record<string, unknown>;
  if (typeof rec.simpleText === "string") return rec.simpleText.trim();
  if (Array.isArray(rec.runs)) {
    return rec.runs
      .map((r) => (r && typeof r === "object" && typeof (r as { text?: unknown }).text === "string" ? (r as { text: string }).text : ""))
      .join("")
      .trim();
  }
  return "";
}

function parseClockToSec(clock: string): number | null {
  const parts = clock
    .trim()
    .split(":")
    .map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export function extractYouTubeWatchMetadata(
  html: string,
  videoId: string
): YouTubeWatchMetadata | null {
  const playerResponse = extractBalancedJson(html, [
    "var ytInitialPlayerResponse =",
    "window['ytInitialPlayerResponse'] =",
    '"ytInitialPlayerResponse":',
  ]);
  if (!playerResponse) return null;

  const initialData = extractBalancedJson(html, [
    "var ytInitialData =",
    "window['ytInitialData'] =",
  ]);

  const videoDetails = (playerResponse.videoDetails ?? {}) as Record<string, unknown>;
  const microformat = (
    (playerResponse.microformat as Record<string, unknown> | undefined)?.playerMicroformatRenderer ?? {}
  ) as Record<string, unknown>;
  const streamingData = (playerResponse.streamingData ?? {}) as Record<string, unknown>;

  const title =
    (typeof videoDetails.title === "string" && videoDetails.title.trim()) ||
    readYtText(microformat.title) ||
    undefined;
  const author =
    (typeof videoDetails.author === "string" && videoDetails.author.trim()) ||
    (typeof microformat.ownerChannelName === "string" && microformat.ownerChannelName.trim()) ||
    undefined;

  const rawLength =
    Number(videoDetails.lengthSeconds) || Number(microformat.lengthSeconds) || 0;
  const durationSec = Number.isFinite(rawLength) && rawLength > 0 ? Math.round(rawLength) : undefined;

  const description =
    (typeof videoDetails.shortDescription === "string" && videoDetails.shortDescription.trim()) ||
    readYtText(microformat.description) ||
    undefined;

  const publishDate =
    typeof microformat.publishDate === "string" && microformat.publishDate.length >= 10
      ? microformat.publishDate.slice(0, 10)
      : undefined;

  const category =
    typeof microformat.category === "string" && microformat.category.trim()
      ? microformat.category.trim()
      : undefined;

  const keywords = Array.isArray(videoDetails.keywords)
    ? videoDetails.keywords.filter((k): k is string => typeof k === "string" && Boolean(k.trim()))
    : undefined;

  // Prefer actual video stream dimensions for true aspect ratio (e.g. 2.39:1 or 9:16)
  let width: number | undefined;
  let height: number | undefined;
  const allFormats = [
    ...(Array.isArray(streamingData.adaptiveFormats) ? streamingData.adaptiveFormats : []),
    ...(Array.isArray(streamingData.formats) ? streamingData.formats : []),
  ] as Array<Record<string, unknown>>;
  const videoFormat = allFormats.find(
    (f) => typeof f.width === "number" && typeof f.height === "number" && f.width > 0 && f.height > 0
  );
  if (videoFormat) {
    width = videoFormat.width as number;
    height = videoFormat.height as number;
  } else {
    const embed = (microformat.embed ?? {}) as Record<string, unknown>;
    if (typeof embed.width === "number" && typeof embed.height === "number") {
      width = embed.width;
      height = embed.height;
    }
  }

  // Pick largest available JPEG thumbnail (i.ytimg.com /vi/*.jpg sends CORS *; /vi_webp/*.webp does not)
  const thumbs = (
    (videoDetails.thumbnail as Record<string, unknown> | undefined)?.thumbnails ?? []
  ) as Array<{ url?: string; width?: number }>;
  const jpgThumb = [...thumbs]
    .filter(
      (t) =>
        typeof t.url === "string" &&
        t.url.startsWith("http") &&
        !t.url.includes("/vi_webp/") &&
        !t.url.includes(".webp")
    )
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  const anyThumb = [...thumbs]
    .filter((t) => typeof t.url === "string" && t.url.startsWith("http"))
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  const rawThumb = jpgThumb?.url || anyThumb?.url;
  const normalizedThumb = rawThumb
    ? rawThumb
        .replace("/vi_webp/", "/vi/")
        .replace(/\.webp(\?|$)/, ".jpg$1")
    : undefined;
  const thumbnailUrl = normalizedThumb || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  // Extract chapters from ytInitialData
  const chaptersMap = new Map<number, string>();
  if (initialData) {
    const chapterRenderers = findObjectsByKey(initialData, "chapterRenderer");
    for (const ch of chapterRenderers) {
      const chTitle = readYtText(ch.title);
      const ms = Number(ch.timeRangeStartMillis);
      if (chTitle && Number.isFinite(ms) && ms >= 0) {
        const sec = Math.round(ms / 1000);
        if (!chaptersMap.has(sec)) chaptersMap.set(sec, chTitle);
      }
    }
    if (chaptersMap.size === 0) {
      const markerItems = findObjectsByKey(initialData, "macroMarkersListItemRenderer");
      for (const item of markerItems) {
        const chTitle = readYtText(item.title);
        const startSecFromTap = Number(
          ((item.onTap as Record<string, unknown> | undefined)?.watchEndpoint as Record<string, unknown> | undefined)
            ?.startTimeSeconds
        );
        const clockText = readYtText(item.timeDescription);
        const parsedSec = Number.isFinite(startSecFromTap)
          ? Math.round(startSecFromTap)
          : parseClockToSec(clockText);
        if (chTitle && parsedSec !== null && parsedSec >= 0 && !chaptersMap.has(parsedSec)) {
          chaptersMap.set(parsedSec, chTitle);
        }
      }
    }
  }

  const chapters: YouTubeChapter[] = Array.from(chaptersMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([timeSec, chTitle]) => ({ timeSec, title: chTitle }));

  if (!title && !author && !description) return null;

  return {
    videoId,
    title,
    author,
    durationSec,
    description,
    publishDate,
    category,
    keywords,
    width,
    height,
    thumbnailUrl,
    chapters,
    metadataLoaded: true,
    source: "youtube-watch",
  };
}

async function fetchViaInnerTube(videoId: string): Promise<YouTubeWatchMetadata | null> {
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.youtube/19.09.37 (Linux; U; Android 11) gzip",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "ANDROID",
            clientVersion: "19.09.37",
            androidSdkVersion: 30,
            hl: "en",
            gl: "US",
          },
        },
        videoId,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    const videoDetails = (data.videoDetails ?? {}) as Record<string, unknown>;
    const microformat = (
      (data.microformat as Record<string, unknown> | undefined)?.playerMicroformatRenderer ?? {}
    ) as Record<string, unknown>;
    const streamingData = (data.streamingData ?? {}) as Record<string, unknown>;

    const title =
      (typeof videoDetails.title === "string" && videoDetails.title.trim()) ||
      readYtText(microformat.title) ||
      undefined;
    const author =
      (typeof videoDetails.author === "string" && videoDetails.author.trim()) ||
      (typeof microformat.ownerChannelName === "string" && microformat.ownerChannelName.trim()) ||
      undefined;

    if (!title && !author) return null;

    const rawLength =
      Number(videoDetails.lengthSeconds) || Number(microformat.lengthSeconds) || 0;
    const durationSec = Number.isFinite(rawLength) && rawLength > 0 ? Math.round(rawLength) : undefined;
    const description =
      (typeof videoDetails.shortDescription === "string" && videoDetails.shortDescription.trim()) ||
      readYtText(microformat.description) ||
      undefined;
    const publishDate =
      typeof microformat.publishDate === "string" && microformat.publishDate.length >= 10
        ? microformat.publishDate.slice(0, 10)
        : undefined;
    const category =
      typeof microformat.category === "string" && microformat.category.trim()
        ? microformat.category.trim()
        : undefined;
    const keywords = Array.isArray(videoDetails.keywords)
      ? videoDetails.keywords.filter((k): k is string => typeof k === "string" && Boolean(k.trim()))
      : undefined;

    let width: number | undefined;
    let height: number | undefined;
    const allFormats = [
      ...(Array.isArray(streamingData.adaptiveFormats) ? streamingData.adaptiveFormats : []),
      ...(Array.isArray(streamingData.formats) ? streamingData.formats : []),
    ] as Array<Record<string, unknown>>;
    const videoFormat = allFormats.find(
      (f) => typeof f.width === "number" && typeof f.height === "number" && f.width > 0 && f.height > 0
    );
    if (videoFormat) {
      width = videoFormat.width as number;
      height = videoFormat.height as number;
    }

    const thumbs = (
      (videoDetails.thumbnail as Record<string, unknown> | undefined)?.thumbnails ?? []
    ) as Array<{ url?: string; width?: number }>;
    const bestThumb = [...thumbs]
      .filter((t) => typeof t.url === "string" && t.url.startsWith("http"))
      .sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;
    const thumbnailUrl =
      bestThumb?.replace("/vi_webp/", "/vi/").replace(/\.webp(\?|$)/, ".jpg$1") ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    return {
      videoId,
      title,
      author,
      durationSec,
      description,
      publishDate,
      category,
      keywords,
      width,
      height,
      thumbnailUrl,
      chapters: [],
      metadataLoaded: true,
      source: "youtube-watch",
    };
  } catch {
    return null;
  }
}

export async function fetchYouTubeWatchMetadata(
  videoId: string
): Promise<YouTubeWatchMetadata | null> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        Cookie:
          "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb.20210328-17-p0.en+FX+100",
      },
    });
    if (res.ok) {
      const html = await res.text();
      const parsed = extractYouTubeWatchMetadata(html, videoId);
      if (parsed) return parsed;
    }
  } catch {
    // Fall through to InnerTube / oEmbed
  }

  const inner = await fetchViaInnerTube(videoId);
  if (inner) return inner;

  try {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
    );
    if (oembedRes.ok) {
      const data = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
        width?: number;
        height?: number;
      };
      if (data.title || data.author_name) {
        return {
          videoId,
          title: data.title,
          author: data.author_name,
          width: typeof data.width === "number" ? data.width : undefined,
          height: typeof data.height === "number" ? data.height : undefined,
          thumbnailUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          chapters: [],
          metadataLoaded: true,
          source: "oembed",
        };
      }
    }
  } catch {
    // Give up cleanly
  }

  return null;
}
