import {
  MAX_TITLE_LENGTH,
  type CreditItem,
  type ProvenanceStep,
  type ReleaseItem,
  type ReleaseKind,
  type ReleaseLinks,
  type TimelineCue,
} from "../types/release";
import { extractYouTubeId, formatTimecode } from "./shareState";

export interface YouTubeChapter {
  timeSec: number;
  title: string;
}

export interface YouTubeAutoFillMetadata {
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
  source: "youtube-watch" | "oembed" | "fallback";
}

const DEFAULT_TEMPLATE_CATALOGS = new Set(["TMD-002", "TMD-003", "TMD-004", "TMD-NEW"]);

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "by",
  "with",
  "from",
  "into",
  "is",
  "are",
  "was",
  "me",
  "my",
  "our",
  "this",
  "that",
  "official",
  "video",
  "audio",
  "music",
  "lyric",
  "lyrics",
  "trailer",
  "teaser",
  "film",
  "short",
  "movie",
  "hd",
  "4k",
  "uhd",
  "60fps",
  "24fps",
  "ft",
  "feat",
  "ost",
  "ep",
  "episode",
]);

const CREDIT_PATTERNS: Array<{ regex: RegExp; role: string }> = [
  { regex: /^(?:directed by|director)\s*[:\-–—]\s*(.+)$/i, role: "Direction" },
  { regex: /^(?:written by|writer|screenplay|story)\s*[:\-–—]\s*(.+)$/i, role: "Writing & Story" },
  { regex: /^(?:produced by|producer)\s*[:\-–—]\s*(.+)$/i, role: "Production" },
  { regex: /^(?:animation|animated by|animators?)\s*[:\-–—]\s*(.+)$/i, role: "Animation" },
  { regex: /^(?:music|original score|score|composed by|composer)\s*[:\-–—]\s*(.+)$/i, role: "Original Score" },
  { regex: /^(?:prod\.?\s*by|beat by)\s*[:\-–—]\s*(.+)$/i, role: "Music Production" },
  { regex: /^(?:sound design|foley|audio)\s*[:\-–—]\s*(.+)$/i, role: "Sound Design" },
  { regex: /^(?:mix(?:ed)?(?: & master(?:ed)?)?|master(?:ed)? by|mixing)\s*[:\-–—]\s*(.+)$/i, role: "Mix & Master" },
  { regex: /^(?:edited by|editor)\s*[:\-–—]\s*(.+)$/i, role: "Editing" },
  { regex: /^(?:cinematography|dop|camera)\s*[:\-–—]\s*(.+)$/i, role: "Cinematography" },
  { regex: /^(?:art(?: direction)?|visuals?|illustrator)\s*[:\-–—]\s*(.+)$/i, role: "Visual Direction" },
  { regex: /^(?:vfx|compositing|color(?:ist)?)\s*[:\-–—]\s*(.+)$/i, role: "VFX & Color" },
  { regex: /^(?:vocals?|sung by|featuring|feat\.?)\s*[:\-–—]\s*(.+)$/i, role: "Vocals" },
];

const TOOL_DETECTORS: Array<{ pattern: RegExp; label: string; layer: string }> = [
  { pattern: /\bblender\b/i, label: "Blender", layer: "3D & Animation" },
  { pattern: /\bunreal(?:\s+engine)?\b/i, label: "Unreal Engine", layer: "Real-Time Scene" },
  { pattern: /\bafter effects\b/i, label: "Adobe After Effects", layer: "Compositing & Post" },
  { pattern: /\bpremiere(?:\s+pro)?\b/i, label: "Adobe Premiere Pro", layer: "Editorial Cut" },
  { pattern: /\bdavinci\s+resolve\b/i, label: "DaVinci Resolve", layer: "Color & Grade" },
  { pattern: /\bableton(?:\s+live)?\b/i, label: "Ableton Live", layer: "Score & Stems" },
  { pattern: /\blogic\s+pro\b/i, label: "Logic Pro", layer: "Score & Mix" },
  { pattern: /\bfl\s+studio\b/i, label: "FL Studio", layer: "Production & Mix" },
  { pattern: /\bflux\b/i, label: "Flux", layer: "AI Keyframes" },
  { pattern: /\bmidjourney\b/i, label: "Midjourney", layer: "Visual Exploration" },
  { pattern: /\bkling\b/i, label: "Kling", layer: "AI Motion" },
  { pattern: /\brunway\b/i, label: "Runway", layer: "Video Generation" },
  { pattern: /\bsora\b/i, label: "Sora", layer: "Video Generation" },
  { pattern: /\bveo\b/i, label: "Veo", layer: "Video Generation" },
  { pattern: /\bluma\b/i, label: "Luma Dream Machine", layer: "Video Generation" },
  { pattern: /\bpika\b/i, label: "Pika", layer: "Motion Effects" },
  { pattern: /\bcomfyui\b/i, label: "ComfyUI", layer: "Pipeline Graph" },
  { pattern: /\bsuno\b/i, label: "Suno", layer: "Audio Concept" },
  { pattern: /\budio\b/i, label: "Udio", layer: "Audio Concept" },
  { pattern: /\belevenlabs\b/i, label: "ElevenLabs", layer: "Voice & Foley" },
];

export async function fetchYouTubeMetadata(
  youtubeUrl: string
): Promise<YouTubeAutoFillMetadata | null> {
  const videoId = extractYouTubeId(youtubeUrl);
  if (!videoId) return null;

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const fallbackThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  // 1. Try our full YouTube watch metadata endpoint (Cloudflare Function / Vite middleware)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6500);
    const res = await fetch(`/api/youtube?id=${encodeURIComponent(videoId)}`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as Partial<YouTubeAutoFillMetadata>;
      if (data.title || data.description || data.author) {
        return {
          videoId,
          title: data.title,
          author: data.author,
          durationSec: data.durationSec,
          description: data.description,
          publishDate: data.publishDate,
          category: data.category,
          keywords: data.keywords,
          width: data.width,
          height: data.height,
          thumbnailUrl: data.thumbnailUrl || fallbackThumb,
          chapters: Array.isArray(data.chapters) ? data.chapters : [],
          metadataLoaded: true,
          source: "youtube-watch",
        };
      }
    }
  } catch {
    // Fall through to CORS-friendly oEmbed endpoints
  }

  // 2. Fallback to CORS-friendly oEmbed endpoints
  const endpoints = [
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint);
      if (!res.ok) continue;
      const data = (await res.json()) as {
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
          thumbnailUrl: data.thumbnail_url || fallbackThumb,
          chapters: [],
          metadataLoaded: true,
          source: "oembed",
        };
      }
    } catch {
      // Try next endpoint
    }
  }

  return {
    videoId,
    thumbnailUrl: fallbackThumb,
    chapters: [],
    metadataLoaded: false,
    source: "fallback",
  };
}

function fitAutoFillTitle(raw: string): string {
  let clean = raw.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if ([...clean].length <= MAX_TITLE_LENGTH) return clean;

  // Strip trailing bracketed upload tags first (e.g. "[4K]", "(Official Short Film)")
  const withoutTag = clean
    .replace(
      /\s*[\[(](?:official|4k|hd|uhd|audio|video|lyric|lyrics|visualizer|teaser|trailer|short film|ost|music video|full movie)[^\])]*[\])]\s*$/i,
      ""
    )
    .trim();
  if (withoutTag.length >= 4) clean = withoutTag;
  if ([...clean].length <= MAX_TITLE_LENGTH) return clean;

  // If there is a trailing pipe or double-slash segment, keep the main title
  const pipeSplit = clean.split(/\s+(?:\||\/\/)\s+/)[0]?.trim();
  if (pipeSplit && pipeSplit.length >= 4 && [...pipeSplit].length <= MAX_TITLE_LENGTH) {
    return pipeSplit;
  }

  // Otherwise trim cleanly at the last word boundary without trailing punctuation
  const chars = [...clean].slice(0, MAX_TITLE_LENGTH + 1).join("");
  const lastSpace = chars.lastIndexOf(" ");
  const cut = (lastSpace >= 8 ? chars.slice(0, lastSpace) : [...clean].slice(0, MAX_TITLE_LENGTH).join(""))
    .replace(/[-:|,/–—\s]+$/, "")
    .trim();
  return cut || [...clean].slice(0, MAX_TITLE_LENGTH).join("").trim();
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function pickItalicWord(title: string): string {
  const words = title
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "";
  const strong = words.find(
    (w) => w.length >= 3 && !STOP_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w)
  );
  return strong || words[words.length - 1] || words[0];
}

function parseClockStringToSec(clock: string): number | null {
  const parts = clock.split(":").map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    if (parts[1] >= 60) return null;
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    if (parts[1] >= 60 || parts[2] >= 60) return null;
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return null;
}

function parseDescriptionTimestamps(description: string, maxSec?: number): YouTubeChapter[] {
  const lines = description.split(/\r?\n/);
  const seen = new Map<number, string>();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Leading timestamp: "0:00 Intro", "[01:24] - Scene 2", "(2:15) Chorus"
    let match = line.match(
      /^[\[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*(?:[-–—|:]\s*)?(.+)$/
    );
    let clock = match?.[1];
    let text = match?.[2];

    // Trailing timestamp: "Intro - 0:00" or "Chorus (1:15)"
    if (!match) {
      match = line.match(
        /^(.+?)\s*(?:[-–—|:]\s*)?[\[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?$/
      );
      if (match) {
        text = match[1];
        clock = match[2];
      }
    }

    if (!clock || !text) continue;
    const timeSec = parseClockStringToSec(clock);
    if (timeSec === null) continue;
    if (maxSec && maxSec > 10 && timeSec >= maxSec) continue;

    const cleaned = text.replace(/^[-–—|:\s]+|[-–—|:\s]+$/g, "").trim();
    if (cleaned.length < 2 || /^https?:\/\//i.test(cleaned)) continue;
    if (!seen.has(timeSec)) {
      seen.set(timeSec, cleaned);
    }
  }

  return Array.from(seen.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([timeSec, title]) => ({ timeSec, title }));
}

function isBoilerplateLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
  if (/^(?:#\S+\s*)+$/i.test(trimmed)) return true;
  if (/^(?:subscribe|follow|like|share|join|watch more|listen on|stream on|links?:)/i.test(trimmed)) {
    return true;
  }
  if (/^[-_=*]{2,}$/.test(trimmed)) return true;
  if (/^[\[(]?(?:\d{1,2}:)?\d{1,2}:\d{2}[\])]?\s+/.test(trimmed)) return true;
  if (CREDIT_PATTERNS.some((c) => c.regex.test(trimmed))) return true;
  return false;
}

function extractCleanNarrativeLines(description: string): string[] {
  const rawLines = description.split(/\r?\n/);
  const cleaned: string[] = [];

  for (const raw of rawLines) {
    if (isBoilerplateLine(raw)) continue;
    const hadUrl = /https?:\/\/\S+/i.test(raw);
    const withoutUrls = raw
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/(?:^|\s)#[\w-]+/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    // Skip dangling link-promo sentences like "Get the files by joining Studio at"
    if (hadUrl && /\b(?:at|on|via|from|here|see|check|visit)\s*:?$/i.test(withoutUrls)) {
      continue;
    }
    if (withoutUrls.length >= 16) {
      cleaned.push(withoutUrls);
    }
  }

  return cleaned;
}

function truncateClean(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLen * 0.55 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function detectReleaseKind(meta: YouTubeAutoFillMetadata): ReleaseKind {
  const title = (meta.title || "").toLowerCase();
  const desc = (meta.description || "").toLowerCase();
  const cat = (meta.category || "").toLowerCase();
  const keywords = (meta.keywords || []).join(" ").toLowerCase();
  const combined = `${title} ${desc} ${keywords}`;

  if (/\b(?:episode|ep\.?\s*\d+|teaser|trailer|part\s*\d+|pilot)\b/.test(title)) {
    return "Episodic Teaser";
  }
  if (
    /\b(?:short\s*film|animated\s*short|open\s*movie|animation|cinema|directed by|short\s*movie)\b/.test(
      combined
    ) ||
    cat.includes("film")
  ) {
    return /\b(?:teaser|trailer|episode)\b/.test(title) ? "Episodic Teaser" : "Short Film + OST";
  }
  if (
    cat === "music" ||
    /\b(?:official audio|music video|lyric video|single|remix|instrumental|bpm|feat\.|ft\.)\b/.test(
      combined
    )
  ) {
    return "Music Single";
  }
  return "Short Film + OST";
}

function detectAspectStamp(
  meta: YouTubeAutoFillMetadata,
  kind: ReleaseKind,
  bpm: number,
  musicalKey: string
): string {
  if (kind === "Music Single") {
    return `${bpm} BPM · ${musicalKey.toUpperCase()}`;
  }
  const title = (meta.title || "").toLowerCase();
  const fps = /\b60\s*fps\b/.test(title) ? "60 FPS" : "24 FPS";
  if (meta.width && meta.height && meta.height > 0) {
    const ratio = meta.width / meta.height;
    if (ratio >= 2.15) return `${fps} · 2.39:1`;
    if (ratio < 0.8) return `${fps} · 9:16`;
    if (ratio <= 1.45) return `${fps} · 4:3`;
  }
  return `${fps} · 16:9`;
}

function extractCreditsFromDescription(
  description: string,
  author: string | undefined,
  kind: ReleaseKind
): CreditItem[] {
  const credits: CreditItem[] = [];
  const seen = new Set<string>();

  if (author) {
    const primaryRole = kind === "Music Single" ? "Artist / Channel" : "Channel / Studio";
    credits.push({ role: primaryRole, name: author });
    seen.add(author.toLowerCase());
  }

  for (const rawLine of description.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.length > 110) continue;
    for (const { regex, role } of CREDIT_PATTERNS) {
      const m = line.match(regex);
      if (!m) continue;
      const person = m[1].replace(/https?:\/\/\S+/gi, "").trim();
      if (!person || person.length < 2) continue;
      if (!seen.has(`${role}:${person}`.toLowerCase())) {
        credits.push({ role, name: person });
        seen.add(`${role}:${person}`.toLowerCase());
      }
      break;
    }
    if (credits.length >= 6) break;
  }

  if (credits.length === 0) {
    credits.push({ role: "Screening Source", name: "YouTube Release" });
  }

  return credits;
}

function extractLinksFromDescription(description: string, youtubeUrl: string): ReleaseLinks {
  const links: ReleaseLinks = { youtube: youtubeUrl };
  const urls = description.match(/https?:\/\/[^\s)>\]"']+/gi) ?? [];

  for (const u of urls) {
    const cleaned = u.replace(/[.,;!?]+$/, "");
    if (!links.spotify && /open\.spotify\.com\//i.test(cleaned)) {
      links.spotify = cleaned;
    } else if (!links.appleMusic && /music\.apple\.com\//i.test(cleaned)) {
      links.appleMusic = cleaned;
    } else if (!links.soundCloud && /soundcloud\.com\//i.test(cleaned)) {
      links.soundCloud = cleaned;
    } else if (!links.discord && /(?:discord\.gg\/|discord\.com\/invite\/)/i.test(cleaned)) {
      links.discord = cleaned;
    }
  }

  return links;
}

function buildCues(
  meta: YouTubeAutoFillMetadata,
  narrativeLines: string[],
  title: string,
  kind: ReleaseKind,
  durationSec: number
): TimelineCue[] {
  const isMusic = kind === "Music Single";

  // 1. Official YouTube chapters
  if (meta.chapters.length > 0) {
    return meta.chapters.map((ch, idx) => ({
      timeSec: Math.min(durationSec, Math.max(0, ch.timeSec)),
      label: `${formatTimecode(ch.timeSec)} · ${
        isMusic ? `Part ${String(idx + 1).padStart(2, "0")}` : `Scene ${String(idx + 1).padStart(2, "0")}`
      }`,
      text: ch.title,
    }));
  }

  // 2. Timestamp lines parsed from description
  if (meta.description) {
    const parsed = parseDescriptionTimestamps(meta.description, durationSec);
    if (parsed.length > 0) {
      return parsed.map((ch, idx) => ({
        timeSec: Math.min(durationSec, Math.max(0, ch.timeSec)),
        label: `${formatTimecode(ch.timeSec)} · ${
          isMusic ? `Part ${String(idx + 1).padStart(2, "0")}` : `Scene ${String(idx + 1).padStart(2, "0")}`
        }`,
        text: ch.title,
      }));
    }
  }

  // 3. Real sentences extracted from the description distributed evenly across runtime
  const sentences = narrativeLines
    .join(" ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18 && s.length <= 160);

  if (sentences.length >= 2) {
    const count = Math.min(4, sentences.length);
    return sentences.slice(0, count).map((sentence, idx) => {
      const sec = idx === 0 ? 0 : Math.round((durationSec * idx) / count);
      const tag =
        idx === 0
          ? isMusic
            ? "Intro"
            : "Opening"
          : idx === count - 1
            ? isMusic
              ? "Outro"
              : "Closing"
            : isMusic
              ? `Section ${String(idx + 1).padStart(2, "0")}`
              : `Scene ${String(idx + 1).padStart(2, "0")}`;
      return {
        timeSec: sec,
        label: `${formatTimecode(sec)} · ${tag}`,
        text: truncateClean(sentence, 130),
      };
    });
  }

  // 4. Clean structured beats matched to duration & title (zero stale template text)
  const safeDur = Math.max(10, durationSec);
  const t1 = Math.max(2, Math.round(safeDur * 0.3));
  const t2 = Math.max(t1 + 2, Math.round(safeDur * 0.65));
  const t3 = Math.max(t2 + 2, Math.round(safeDur * 0.88));
  const byAuthor = meta.author ? ` by ${meta.author}` : "";

  if (isMusic) {
    return [
      {
        timeSec: 0,
        label: "00:00 · Intro",
        text: `Opening arrangement for "${title}"${byAuthor}.`,
      },
      {
        timeSec: t1,
        label: `${formatTimecode(t1)} · Main Theme`,
        text: "Primary melody and rhythmic pocket settle in.",
      },
      {
        timeSec: t2,
        label: `${formatTimecode(t2)} · Bridge`,
        text: "Dynamic lift and harmonic turnaround.",
      },
      ...(safeDur >= 20
        ? [
            {
              timeSec: t3,
              label: `${formatTimecode(t3)} · Outro`,
              text: "Final refrain and tail fade.",
            },
          ]
        : []),
    ];
  }

  return [
    {
      timeSec: 0,
      label: "00:00 · Opening Frame",
      text: `Opening shot and title beat for "${title}"${byAuthor}.`,
    },
    {
      timeSec: t1,
      label: `${formatTimecode(t1)} · Scene 02`,
      text: "Midpoint visual transition and sound cue.",
    },
    {
      timeSec: t2,
      label: `${formatTimecode(t2)} · Climax`,
      text: "Peak sequence and full score swell.",
    },
    ...(safeDur >= 20
      ? [
          {
            timeSec: t3,
            label: `${formatTimecode(t3)} · End Titles`,
            text: "Closing beat and rolling studio credits.",
          },
        ]
      : []),
  ];
}

function buildProvenance(
  meta: YouTubeAutoFillMetadata,
  subtitle: string
): ProvenanceStep[] {
  const haystack = `${meta.title || ""} ${meta.description || ""} ${(meta.keywords || []).join(" ")}`;
  const detected: ProvenanceStep[] = [];
  const usedLayers = new Set<string>();

  for (const tool of TOOL_DETECTORS) {
    if (tool.pattern.test(haystack) && !usedLayers.has(tool.layer)) {
      usedLayers.add(tool.layer);
      detected.push({
        layer: tool.layer,
        models: tool.label,
        direction: `Detected from YouTube release notes for "${meta.title || meta.videoId}".`,
        humanEdit: "Assembled and finished in the final YouTube screening master.",
      });
    }
    if (detected.length >= 3) break;
  }

  if (detected.length > 0) return detected;

  return [
    {
      layer: "YouTube Master Screening",
      models: meta.author ? `Published by ${meta.author}` : "YouTube Screening Embed",
      direction: subtitle,
      humanEdit: "Imported video metadata, runtime, and scene markers via Drop Builder.",
    },
  ];
}

export function buildAutoFilledReleaseFromYouTube(
  draft: ReleaseItem,
  meta: YouTubeAutoFillMetadata,
  rawYoutubeUrl: string
): ReleaseItem {
  const rawTitle = meta.title?.trim() || draft.title.trim() || "Unnamed";
  const nextTitle = fitAutoFillTitle(rawTitle) || "Unnamed";
  const kind = detectReleaseKind(meta);

  const durationSec =
    meta.durationSec && meta.durationSec > 0
      ? Math.max(5, Math.min(3600, Math.round(meta.durationSec)))
      : draft.audio.durationSec > 0
        ? draft.audio.durationSec
        : 0;
  const runtimeLabel = durationSec > 0 ? formatTimecode(durationSec) : "";

  const desc = meta.description || "";
  const bpmMatch = desc.match(/\b(\d{2,3})\s*bpm\b/i) || nextTitle.match(/\b(\d{2,3})\s*bpm\b/i);
  const nextBpm = bpmMatch
    ? Math.max(40, Math.min(200, Number(bpmMatch[1])))
    : draft.audio.bpm > 0
      ? draft.audio.bpm
      : kind === "Music Single"
        ? 84
        : 0;

  const keyMatch = desc.match(/\bkey\s*(?:of|:)?\s*([A-G][#b]?\s*(?:maj|min|m|major|minor)\d?)\b/i);
  const nextKey = keyMatch
    ? keyMatch[1].replace(/\s+/g, "")
    : draft.audio.musicalKey.trim() || (kind === "Music Single" ? "F#m9" : "");

  const narrativeLines = extractCleanNarrativeLines(desc);
  const firstNarrative = narrativeLines[0] || "";
  const combinedNarrative = narrativeLines.slice(0, 3).join(" ");

  const subtitle = firstNarrative
    ? truncateClean(firstNarrative.split(/(?<=[.!?])\s+/)[0] || firstNarrative, 92)
    : meta.author
      ? `${kind} · Published by ${meta.author}`
      : `YouTube screening drop (${meta.videoId})`;

  const logline = combinedNarrative
    ? truncateClean(combinedNarrative, 250)
    : `${nextTitle}${meta.author ? ` by ${meta.author}` : ""}. Imported directly from YouTube for screening, timestamped team review, and press kit export.`;

  const cleanCode = meta.videoId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase() || "DROP";
  const catalogNo =
    !draft.catalogNo.trim() || DEFAULT_TEMPLATE_CATALOGS.has(draft.catalogNo)
      ? `YT-${cleanCode}`
      : draft.catalogNo;

  const aspectLabel = detectAspectStamp(meta, kind, nextBpm, nextKey);
  const credits = extractCreditsFromDescription(desc, meta.author, kind);
  const links = extractLinksFromDescription(desc, rawYoutubeUrl);
  const cues = buildCues(meta, narrativeLines, nextTitle, kind, durationSec);
  const provenance = buildProvenance(meta, subtitle);

  return {
    ...draft,
    slug: slugify(nextTitle) || `yt-${meta.videoId.toLowerCase()}`,
    catalogNo,
    title: nextTitle,
    italicWord: pickItalicWord(nextTitle),
    subtitle,
    kind,
    releaseDate: meta.publishDate || draft.releaseDate,
    runtimeLabel,
    aspectLabel,
    coverUrl: meta.thumbnailUrl || draft.coverUrl,
    youtubeUrl: rawYoutubeUrl,
    videoUrl: undefined,
    localVideoKey: undefined,
    logline,
    audio: {
      ...draft.audio,
      durationSec,
      bpm: nextBpm,
      musicalKey: nextKey,
      chords: [],
      melody: [],
    },
    cues,
    credits,
    provenance,
    links,
  };
}
