import { isSupabaseConfigured, supabase } from "../lib/supabase";
import type { AccentId, ReleaseItem, ReleaseKind, ReviewCategory, ReviewPin } from "../types/release";

const STORAGE_BUCKET = "release-assets";

interface ReleaseRow {
  id: string;
  slug: string;
  catalog_no: string;
  title: string;
  italic_word: string | null;
  subtitle: string;
  kind: string;
  release_date: string;
  runtime_label: string;
  aspect_label: string;
  cover_url: string;
  youtube_url: string | null;
  logline: string;
  accent_id: string;
  audio: ReleaseItem["audio"];
  stems: ReleaseItem["stems"];
  cues: ReleaseItem["cues"];
  credits: ReleaseItem["credits"];
  provenance: ReleaseItem["provenance"];
  links: ReleaseItem["links"];
  is_default: boolean;
  sort_order: number;
}

interface ReviewPinRow {
  id: string;
  release_id: string;
  timestamp_sec: number;
  category: string;
  author: string;
  note: string;
  status: string;
  created_at: string;
}

type StoredAudioJson = ReleaseItem["audio"] & {
  videoUrl?: string;
  localVideoKey?: string;
};

function rowToRelease(row: ReleaseRow): ReleaseItem {
  const rawAudio = (row.audio ?? {
    durationSec: 0,
    bpm: 0,
    musicalKey: "",
    chords: [],
    melody: [],
  }) as StoredAudioJson;
  const { videoUrl, localVideoKey, ...audioOnly } = rawAudio;
  return {
    id: row.id,
    slug: row.slug,
    catalogNo: row.catalog_no,
    title: row.title,
    italicWord: row.italic_word ?? undefined,
    subtitle: row.subtitle,
    kind: row.kind as ReleaseKind,
    releaseDate: row.release_date,
    runtimeLabel: row.runtime_label,
    aspectLabel: row.aspect_label,
    coverUrl: row.cover_url,
    youtubeUrl: row.youtube_url ?? undefined,
    videoUrl: typeof videoUrl === "string" && videoUrl.trim() ? videoUrl : undefined,
    localVideoKey: typeof localVideoKey === "string" && localVideoKey.trim() ? localVideoKey : undefined,
    logline: row.logline,
    accentId: (row.accent_id || "terracotta") as AccentId,
    audio: {
      ...audioOnly,
      audioUrl:
        audioOnly.audioUrl && !audioOnly.audioUrl.startsWith("blob:")
          ? audioOnly.audioUrl
          : undefined,
    },
    stems: Array.isArray(row.stems) ? row.stems : [],
    cues: Array.isArray(row.cues) ? row.cues : [],
    credits: Array.isArray(row.credits) ? row.credits : [],
    provenance: Array.isArray(row.provenance) ? row.provenance : [],
    links: row.links ?? {},
  };
}

function releaseToRow(
  release: ReleaseItem,
  options?: { isDefault?: boolean; sortOrder?: number }
): ReleaseRow {
  const cleanAudioUrl =
    release.audio.audioUrl && !release.audio.audioUrl.startsWith("blob:")
      ? release.audio.audioUrl
      : undefined;
  const cleanVideoUrl =
    release.videoUrl &&
    !release.videoUrl.startsWith("blob:") &&
    !release.videoUrl.startsWith("data:")
      ? release.videoUrl
      : undefined;
  const cleanCoverUrl = release.coverUrl.startsWith("blob:") ? "" : release.coverUrl;

  const packedAudio: StoredAudioJson = {
    ...release.audio,
    audioUrl: cleanAudioUrl,
    ...(cleanVideoUrl ? { videoUrl: cleanVideoUrl } : {}),
    ...(release.localVideoKey ? { localVideoKey: release.localVideoKey } : {}),
  };

  return {
    id: release.id,
    slug: release.slug,
    catalog_no: release.catalogNo,
    title: release.title,
    italic_word: release.italicWord ?? null,
    subtitle: release.subtitle,
    kind: release.kind,
    release_date: release.releaseDate,
    runtime_label: release.runtimeLabel,
    aspect_label: release.aspectLabel,
    cover_url: cleanCoverUrl,
    youtube_url: release.youtubeUrl ?? null,
    logline: release.logline,
    accent_id: release.accentId,
    audio: packedAudio,
    stems: release.stems,
    cues: release.cues,
    credits: release.credits,
    provenance: release.provenance,
    links: release.links,
    is_default: options?.isDefault ?? false,
    sort_order: options?.sortOrder ?? 0,
  };
}

function rowToPin(row: ReviewPinRow): ReviewPin {
  return {
    id: row.id,
    releaseId: row.release_id,
    timestampSec: Number(row.timestamp_sec) || 0,
    category: row.category as ReviewCategory,
    author: row.author,
    note: row.note,
    status: row.status === "Resolved" ? "Resolved" : "Open",
    createdAt: row.created_at,
  };
}

function pinToRow(pin: ReviewPin): ReviewPinRow {
  return {
    id: pin.id,
    release_id: pin.releaseId,
    timestamp_sec: pin.timestampSec,
    category: pin.category,
    author: pin.author,
    note: pin.note,
    status: pin.status,
    created_at: pin.createdAt,
  };
}

export async function fetchReleasesFromDb(): Promise<ReleaseItem[] | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from("releases")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("updated_at", { ascending: false });

  if (error || !data) {
    console.warn("Supabase fetchReleasesFromDb failed:", error?.message);
    return null;
  }
  return (data as ReleaseRow[]).map(rowToRelease);
}

export async function upsertReleaseInDb(
  release: ReleaseItem,
  isDefault = false,
  sortOrder?: number
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const row = {
    ...releaseToRow(release, {
      isDefault,
      sortOrder: sortOrder ?? (isDefault ? 1 : 0),
    }),
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("releases").upsert(row, { onConflict: "id" });
  if (error) {
    console.warn("Supabase upsertReleaseInDb failed:", error.message);
    return false;
  }
  return true;
}

export async function deleteReleaseInDb(id: string): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const { error } = await supabase.from("releases").delete().eq("id", id);
  if (error) {
    console.warn("Supabase deleteReleaseInDb failed:", error.message);
    return false;
  }
  return true;
}

export async function deleteReleasesInDb(ids: string[]): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || ids.length === 0) return false;
  const { error } = await supabase.from("releases").delete().in("id", ids);
  if (error) {
    console.warn("Supabase deleteReleasesInDb failed:", error.message);
    return false;
  }
  return true;
}

export async function resetCatalogInDb(
  defaults: ReleaseItem[],
  defaultPins: ReviewPin[]
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;

  const defaultIdSet = new Set(defaults.map((r) => r.id));
  const { data: existingRows, error: listErr } = await supabase
    .from("releases")
    .select("id");

  if (listErr) {
    console.warn("Supabase resetCatalog list releases failed:", listErr.message);
    return false;
  }

  const idsToDelete = (existingRows ?? [])
    .map((r: { id: string }) => r.id)
    .filter((id) => !defaultIdSet.has(id));

  if (idsToDelete.length > 0) {
    const { error: delReleasesErr } = await supabase
      .from("releases")
      .delete()
      .in("id", idsToDelete);

    if (delReleasesErr) {
      console.warn("Supabase resetCatalog delete custom releases failed:", delReleasesErr.message);
      return false;
    }
  }

  const defaultRows = defaults.map((rel, idx) => ({
    ...releaseToRow(rel, { isDefault: true, sortOrder: idx + 1 }),
    updated_at: new Date().toISOString(),
  }));
  const { error: upsertRelErr } = await supabase
    .from("releases")
    .upsert(defaultRows, { onConflict: "id" });

  if (upsertRelErr) {
    console.warn("Supabase resetCatalog upsert defaults failed:", upsertRelErr.message);
    return false;
  }

  const { error: clearPinsErr } = await supabase
    .from("review_pins")
    .delete()
    .neq("id", "__none__");
  if (clearPinsErr) {
    console.warn("Supabase resetCatalog clear pins failed:", clearPinsErr.message);
    return false;
  }

  const { error: insertPinsErr } = await supabase
    .from("review_pins")
    .upsert(defaultPins.map(pinToRow), { onConflict: "id" });

  if (insertPinsErr) {
    console.warn("Supabase resetCatalog seed pins failed:", insertPinsErr.message);
    return false;
  }

  return true;
}

export async function fetchReviewPinsFromDb(): Promise<ReviewPin[] | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from("review_pins")
    .select("*")
    .order("timestamp_sec", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !data) {
    console.warn("Supabase fetchReviewPinsFromDb failed:", error?.message);
    return null;
  }
  return (data as ReviewPinRow[]).map(rowToPin);
}

export async function insertReviewPinInDb(pin: ReviewPin): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const { error } = await supabase.from("review_pins").upsert(pinToRow(pin), { onConflict: "id" });
  if (error) {
    console.warn("Supabase insertReviewPinInDb failed:", error.message);
    return false;
  }
  return true;
}

export async function updateReviewPinStatusInDb(
  id: string,
  status: "Open" | "Resolved"
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const { error } = await supabase.from("review_pins").update({ status }).eq("id", id);
  if (error) {
    console.warn("Supabase updateReviewPinStatusInDb failed:", error.message);
    return false;
  }
  return true;
}

export async function deleteReviewPinInDb(id: string): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const { error } = await supabase.from("review_pins").delete().eq("id", id);
  if (error) {
    console.warn("Supabase deleteReviewPinInDb failed:", error.message);
    return false;
  }
  return true;
}

export async function uploadAssetToStorage(
  folder: "covers" | "audio" | "videos",
  releaseId: string,
  blob: Blob,
  ext: string,
  contentType: string
): Promise<string | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const safeId = releaseId.replace(/[^a-zA-Z0-9_-]/g, "-") || "drop";
  const path = `${folder}/${safeId}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, blob, {
    contentType,
    cacheControl: "3600",
    upsert: true,
  });
  if (error) {
    console.warn("Supabase storage upload failed:", error.message);
    return null;
  }
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return data.publicUrl || null;
}

export async function createSharedSessionInDb(
  mode: "drop" | "review",
  releaseId: string
): Promise<string | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const shortId = `${mode === "review" ? "rv" : "dr"}-${Math.random().toString(36).slice(2, 8)}`;
  const { error } = await supabase
    .from("shared_sessions")
    .insert({ id: shortId, mode, release_id: releaseId });

  if (error) {
    console.warn("Supabase createSharedSessionInDb failed:", error.message);
    return null;
  }
  return shortId;
}

export async function fetchSharedSessionFromDb(
  sessionId: string
): Promise<{ mode: "drop" | "review"; releaseId: string } | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from("shared_sessions")
    .select("mode, release_id")
    .eq("id", sessionId)
    .maybeSingle();

  if (error || !data) return null;
  return {
    mode: data.mode === "review" ? "review" : "drop",
    releaseId: data.release_id,
  };
}

export function subscribeToStudioRealtime(callbacks: {
  onReleaseChange: () => void;
  onPinChange: () => void;
}): () => void {
  if (!supabase || !isSupabaseConfigured) return () => {};
  const channel = supabase
    .channel("moon-release-room-live")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "releases" },
      () => callbacks.onReleaseChange()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "review_pins" },
      () => callbacks.onPinChange()
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
