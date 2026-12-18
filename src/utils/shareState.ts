import { MAX_TITLE_LENGTH, type ReleaseItem, type ReviewPin } from "../types/release";

export function formatTimecode(seconds: number, withTenths = false): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const base = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  if (!withTenths) return base;
  const tenths = Math.floor((safe % 1) * 10);
  return `${base}.${tenths}`;
}

export type ReleasePlaybackSource = "video" | "youtube" | "audio" | "stems" | "none";

export function getReleasePlaybackSource(release: ReleaseItem): ReleasePlaybackSource {
  if (release.videoUrl?.trim()) return "video";
  if (extractYouTubeId(release.youtubeUrl)) return "youtube";
  if (release.audio.audioUrl?.trim()) return "audio";
  if (release.audio.durationSec > 0 && release.audio.chords.length > 0) return "stems";
  return "none";
}

export function getReleaseSourceTag(release: ReleaseItem): string {
  const source = getReleasePlaybackSource(release);
  if (source === "video") return "Film File";
  if (source === "youtube") return "YouTube";
  if (source === "audio") return "Audio Track";
  if (source === "stems") return "Stem Demo";
  return "Blank Draft";
}

export function isEmptyDraftRelease(release: ReleaseItem): boolean {
  const title = release.title.trim();
  const hasTitle = Boolean(title) && title !== "Unnamed";
  return (
    !hasTitle &&
    !release.catalogNo.trim() &&
    !release.subtitle.trim() &&
    !release.logline.trim() &&
    !release.coverUrl.trim() &&
    !release.youtubeUrl?.trim() &&
    !release.videoUrl?.trim() &&
    !release.audio.audioUrl?.trim() &&
    release.credits.length === 0 &&
    release.cues.length === 0 &&
    release.provenance.length === 0
  );
}

export function deriveTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, "");
  const cleaned = withoutExt
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Unnamed";
  const chars = [...cleaned];
  if (chars.length <= MAX_TITLE_LENGTH) return cleaned;
  const slice = chars.slice(0, MAX_TITLE_LENGTH + 1).join("");
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace >= 6 ? slice.slice(0, lastSpace) : chars.slice(0, MAX_TITLE_LENGTH).join("")).trim();
}

export function pickItalicWordFromTitle(title: string): string {
  const words = title
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "";
  const stop = new Set(["a", "an", "the", "and", "or", "of", "in", "on", "at", "to", "for", "by", "with"]);
  return words.find((w) => w.length >= 3 && !stop.has(w.toLowerCase())) || words[words.length - 1] || words[0];
}

export function extractYouTubeId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    if (url.hostname.includes("youtu.be")) {
      const id = url.pathname.replace("/", "").slice(0, 11);
      return id.length === 11 ? id : null;
    }
    if (url.hostname.includes("youtube.com")) {
      const v = url.searchParams.get("v");
      if (v && v.length === 11) return v;
      const parts = url.pathname.split("/").filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === "embed" || p === "shorts" || p === "live");
      if (embedIdx !== -1 && parts[embedIdx + 1]) {
        const candidate = parts[embedIdx + 1].slice(0, 11);
        return candidate.length === 11 ? candidate : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function fetchYouTubeOEmbed(
  youtubeUrl: string
): Promise<{
  title?: string;
  author?: string;
  thumbnailUrl?: string;
  videoId: string;
  metadataLoaded: boolean;
} | null> {
  const videoId = extractYouTubeId(youtubeUrl);
  if (!videoId) return null;
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const fallbackThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const endpoints = [
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint);
      if (!res.ok) continue;
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      if (data.title || data.author_name) {
        return {
          videoId,
          title: data.title,
          author: data.author_name,
          thumbnailUrl: data.thumbnail_url || fallbackThumb,
          metadataLoaded: true,
        };
      }
    } catch {
      // Try next endpoint
    }
  }

  return { videoId, thumbnailUrl: fallbackThumb, metadataLoaded: false };
}

export function sanitizeReleaseForShare(release: ReleaseItem): {
  release: ReleaseItem;
  strippedInlineCover: boolean;
} {
  let next = release;
  let strippedInlineCover = false;

  if ((release.coverUrl.startsWith("data:") && release.coverUrl.length > 4000) || release.coverUrl.startsWith("blob:")) {
    next = { ...next, coverUrl: "" };
    strippedInlineCover = true;
  }

  if (next.videoUrl && (next.videoUrl.startsWith("blob:") || next.videoUrl.startsWith("data:"))) {
    next = { ...next, videoUrl: undefined, localVideoKey: undefined };
    strippedInlineCover = true;
  } else if (next.localVideoKey) {
    next = { ...next, localVideoKey: undefined };
  }

  if (
    next.audio.audioUrl &&
    (next.audio.audioUrl.startsWith("blob:") || next.audio.audioUrl.startsWith("data:"))
  ) {
    next = {
      ...next,
      audio: { ...next.audio, audioUrl: undefined, localAudioKey: undefined },
    };
    strippedInlineCover = true;
  } else if (next.audio.localAudioKey) {
    next = {
      ...next,
      audio: { ...next.audio, localAudioKey: undefined },
    };
  }

  return { release: next, strippedInlineCover };
}

export function encodeSharePayload(payload: { release?: ReleaseItem; pins?: ReviewPin[] }): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeSharePayload(
  token: string
): { release?: ReleaseItem; pins?: ReviewPin[] } | null {
  try {
    let base64 = token.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) base64 += "=";
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as { release?: ReleaseItem; pins?: ReviewPin[] };
  } catch {
    return null;
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain"): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function formatReviewMarkdown(release: ReleaseItem, pins: ReviewPin[]): string {
  const lines = [
    `# Studio Review Notes: ${release.title} (${release.catalogNo})`,
    `Format: ${release.kind} | Runtime: ${release.runtimeLabel}`,
    "",
  ];
  const sorted = [...pins].sort((a, b) => a.timestampSec - b.timestampSec);
  if (sorted.length === 0) {
    lines.push("No review pins logged yet.");
    return lines.join("\n");
  }
  sorted.forEach((pin) => {
    const mark = pin.status === "Resolved" ? "[x]" : "[ ]";
    lines.push(
      `- ${mark} **${formatTimecode(pin.timestampSec, true)}** (${pin.category}) [${pin.author}]: ${pin.note}`
    );
  });
  return lines.join("\n");
}

export function formatAttributionText(release: ReleaseItem): string {
  const creditsBlock = release.credits.map((c) => `${c.role}: ${c.name}`).join("\n");
  const provenanceBlock = release.provenance
    .map((p) => `- ${p.layer}: ${p.models} (${p.humanEdit})`)
    .join("\n");

  return [
    `${release.title} [${release.catalogNo}]`,
    release.subtitle,
    "",
    "CREDITS",
    creditsBlock,
    "",
    "AI PIPELINE & PROVENANCE",
    provenanceBlock,
  ].join("\n");
}

export function buildEmbedSnippet(release: ReleaseItem, pageUrl: string): string {
  return `<iframe src="${pageUrl}" title="${release.title} by The Moon Devs" width="100%" height="620" style="border:1px solid rgba(255,255,255,0.2);border-radius:24px;background:#000000;" loading="lazy"></iframe>`;
}
