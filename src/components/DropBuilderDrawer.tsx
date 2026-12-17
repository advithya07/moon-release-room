import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  Link2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { usePresence } from "../hooks/usePresence";
import { isSupabaseConfigured } from "../lib/supabase";
import { uploadAssetToStorage } from "../services/releaseRoomApi";
import {
  MAX_TITLE_LENGTH,
  type CreditItem,
  type ProvenanceStep,
  type ReleaseItem,
  type ReleaseKind,
  type TimelineCue,
} from "../types/release";
import {
  copyToClipboard,
  downloadTextFile,
  encodeSharePayload,
  formatTimecode,
  sanitizeReleaseForShare,
} from "../utils/shareState";
import {
  buildAutoFilledReleaseFromYouTube,
  fetchYouTubeMetadata,
} from "../utils/youtubeAutofill";
import { SmoothCollapse } from "./SmoothCollapse";
import { InfoTip } from "./InfoTip";

interface DropBuilderDrawerProps {
  open: boolean;
  activeRelease: ReleaseItem;
  isDefaultRelease: boolean;
  onLivePreview: (release: ReleaseItem) => void;
  onSaveRelease: (release: ReleaseItem) => void;
  onRevertPreview: (snapshot: ReleaseItem) => void;
  onDeleteRelease: (id: string) => void;
  onResetAllDefaults: () => void;
  onCreateShareUrl?: (mode: "drop" | "review", releaseOverride?: ReleaseItem) => Promise<string>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function compressImageToBlob(
  file: File,
  maxDim = 1200
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const src = reader.result;
      if (typeof src !== "string") {
        reject(new Error("Invalid image result."));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image format."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ blob: file, dataUrl: src });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
        canvas.toBlob(
          (blob) => resolve({ blob: blob ?? file, dataUrl }),
          "image/jpeg",
          0.88
        );
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function probeAudioDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const el = new Audio();
    el.preload = "metadata";
    const done = (val: number | null) => {
      el.src = "";
      resolve(val);
    };
    const timer = window.setTimeout(() => done(null), 5000);
    el.addEventListener("loadedmetadata", () => {
      window.clearTimeout(timer);
      done(Number.isFinite(el.duration) && el.duration > 0 ? Math.round(el.duration) : null);
    });
    el.addEventListener("error", () => {
      window.clearTimeout(timer);
      done(null);
    });
    el.src = url;
  });
}

const BLANK_CHORDS = [
  [185.0, 220.0, 277.18, 329.63],
  [146.83, 220.0, 277.18, 329.63],
  [164.81, 246.94, 311.13, 369.99],
  [138.59, 207.65, 246.94, 329.63],
];

const BLANK_MELODY = [554.37, 493.88, 440.0, 369.99, 440.0, 493.88, 659.25, 554.37];

const BLANK_STEMS = [
  { id: "chords" as const, label: "Chords", detail: "Warm pad harmony" },
  { id: "melody" as const, label: "Melody", detail: "Lead motif" },
  { id: "texture" as const, label: "Texture", detail: "Room & rhythm groove" },
];

export function DropBuilderDrawer({
  open,
  activeRelease,
  isDefaultRelease,
  onLivePreview,
  onSaveRelease,
  onRevertPreview,
  onDeleteRelease,
  onResetAllDefaults,
  onCreateShareUrl,
  onClose,
  onNotify,
}: DropBuilderDrawerProps) {
  const { mounted, state, onTransitionEnd, onAnimationEnd } = usePresence(open, 360);
  const snapshotRef = useRef<ReleaseItem>(structuredClone(activeRelease));
  const [draft, setDraft] = useState<ReleaseItem>(() => structuredClone(activeRelease));
  const [fetchingYt, setFetchingYt] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [cuesOpen, setCuesOpen] = useState(false);
  const [provenanceOpen, setProvenanceOpen] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const cloned = structuredClone(activeRelease);
      snapshotRef.current = cloned;
      setDraft(structuredClone(cloned));
      setCreditsOpen(false);
      setCuesOpen(false);
      setProvenanceOpen(false);
    }
    wasOpenRef.current = open;
  }, [open, activeRelease]);

  const pushLive = (next: ReleaseItem) => {
    setDraft(next);
    onLivePreview(next);
  };

  const updateField = <K extends keyof ReleaseItem>(key: K, value: ReleaseItem[K]) => {
    let nextValue = value;
    if ((key === "title" || key === "italicWord") && typeof value === "string") {
      nextValue = [...value].slice(0, MAX_TITLE_LENGTH).join("") as ReleaseItem[K];
    }
    pushLive({ ...draft, [key]: nextValue });
  };

  const handleFetchYouTube = async () => {
    const raw = draft.youtubeUrl?.trim() || "";
    if (!raw) {
      onNotify("Paste a YouTube video URL first (watch?v=... or youtu.be/...).");
      return;
    }
    setFetchingYt(true);
    const info = await fetchYouTubeMetadata(raw);
    setFetchingYt(false);
    if (!info) {
      onNotify("Use a single YouTube video URL (watch?v=... or youtu.be/...), not a channel link.");
      return;
    }
    const updated = buildAutoFilledReleaseFromYouTube(draft, info, raw);
    pushLive(updated);
    if (info.source === "youtube-watch") {
      onNotify(
        `Auto-filled "${updated.title}" · ${updated.cues.length} scenes, ${updated.credits.length} credits (${updated.runtimeLabel}).`
      );
    } else if (info.metadataLoaded) {
      onNotify(
        `Loaded "${updated.title}", cover, and starter scenes from YouTube.`
      );
    } else {
      onNotify("Loaded YouTube embed and thumbnail; full lookup was blocked offline.");
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingCover(true);
    try {
      const { blob, dataUrl } = await compressImageToBlob(file);
      const uploadedUrl = await uploadAssetToStorage(
        "covers",
        draft.id,
        blob,
        "jpg",
        "image/jpeg"
      );
      if (uploadedUrl) {
        updateField("coverUrl", uploadedUrl);
        onNotify("Uploaded cover artwork to Supabase Storage.");
      } else {
        updateField("coverUrl", dataUrl);
        onNotify("Updated cover artwork from local image.");
      }
    } catch {
      onNotify("Could not read that image file. Try a PNG or JPG.");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingAudio(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      const detectedSec = await probeAudioDuration(objectUrl);
      URL.revokeObjectURL(objectUrl);

      const ext = file.name.split(".").pop()?.toLowerCase() || "mp3";
      const uploadedUrl = await uploadAssetToStorage(
        "audio",
        draft.id,
        file,
        ext,
        file.type || "audio/mpeg"
      );

      if (!uploadedUrl) {
        onNotify("Cloud storage unavailable. Paste a hosted MP3/WAV URL instead.");
        return;
      }

      const nextDuration = detectedSec ?? draft.audio.durationSec;
      const nextRuntime = detectedSec ? formatTimecode(detectedSec) : draft.runtimeLabel;
      pushLive({
        ...draft,
        runtimeLabel: nextRuntime,
        audio: {
          ...draft.audio,
          audioUrl: uploadedUrl,
          durationSec: nextDuration,
        },
      });
      onNotify(`Uploaded ${file.name} to Supabase Storage (${nextRuntime}).`);
    } catch {
      onNotify("Could not upload that audio file. Try an MP3, WAV, or OGG under 50 MB.");
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleAudioUrlBlur = async () => {
    const url = draft.audio.audioUrl?.trim();
    if (!url) return;
    const detectedSec = await probeAudioDuration(url);
    if (detectedSec && detectedSec !== draft.audio.durationSec) {
      pushLive({
        ...draft,
        runtimeLabel: formatTimecode(detectedSec),
        audio: {
          ...draft.audio,
          durationSec: detectedSec,
        },
      });
      onNotify(`Detected audio duration: ${formatTimecode(detectedSec)}.`);
    }
  };

  const handleCreateNewBlank = () => {
    const id = `studio-drop-${Date.now().toString().slice(-4)}`;
    const fresh: ReleaseItem = {
      id,
      slug: id,
      catalogNo: "",
      title: "Unnamed",
      italicWord: "",
      subtitle: "",
      kind: "Short Film + OST",
      releaseDate: new Date().toISOString().slice(0, 10),
      runtimeLabel: "",
      aspectLabel: "",
      coverUrl: "",
      youtubeUrl: "",
      logline: "",
      accentId: "terracotta",
      audio: {
        durationSec: 0,
        bpm: 0,
        musicalKey: "",
        chords: BLANK_CHORDS.map((c) => [...c]),
        melody: [...BLANK_MELODY],
        audioUrl: undefined,
      },
      stems: BLANK_STEMS.map((s) => ({ ...s })),
      cues: [],
      credits: [],
      provenance: [],
      links: {},
    };
    snapshotRef.current = structuredClone(fresh);
    setCreditsOpen(false);
    setCuesOpen(false);
    setProvenanceOpen(false);
    pushLive(fresh);
    onSaveRelease(fresh);
    onNotify("Started a blank release draft.");
  };

  const handleCopyShareUrl = async () => {
    const slug =
      draft.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "custom-release";
    const ready: ReleaseItem = { ...draft, slug };
    onSaveRelease(ready);

    let url = "";
    let strippedInlineCover = false;
    if (onCreateShareUrl) {
      url = await onCreateShareUrl("drop", ready);
    } else {
      const sanitized = sanitizeReleaseForShare(ready);
      strippedInlineCover = sanitized.strippedInlineCover;
      const token = encodeSharePayload({ release: sanitized.release });
      url = `${window.location.origin}${window.location.pathname}#drop=${token}`;
    }

    const copied = await copyToClipboard(url);
    if (copied) {
      onNotify(
        strippedInlineCover
          ? "Saved & copied share URL (local uploaded image stays on this device)."
          : "Saved release and copied shareable URL."
      );
    } else {
      onNotify("Saved release. Share URL ready: copy from your browser or Export JSON.");
    }
  };

  const handleExportJson = () => {
    downloadTextFile(
      `${draft.slug || "release"}-config.json`,
      JSON.stringify(draft, null, 2),
      "application/json"
    );
    onNotify("Downloaded release-config.json.");
  };

  const handleUpdateCredit = (idx: number, patch: Partial<CreditItem>) => {
    const next = draft.credits.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    updateField("credits", next);
  };

  const handleAddCredit = () => {
    updateField("credits", [...draft.credits, { role: "", name: "" }]);
  };

  const handleRemoveCredit = (idx: number) => {
    updateField(
      "credits",
      draft.credits.filter((_, i) => i !== idx)
    );
  };

  const handleUpdateCue = (idx: number, patch: Partial<TimelineCue>) => {
    const next = draft.cues.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    updateField("cues", next);
  };

  const handleAddCue = () => {
    const maxSec = draft.audio.durationSec > 0 ? draft.audio.durationSec : 3600;
    const nextSec = Math.min(
      maxSec,
      draft.cues.length > 0 ? draft.cues[draft.cues.length - 1].timeSec + 20 : 0
    );
    updateField("cues", [
      ...draft.cues,
      {
        timeSec: nextSec,
        label: `${formatTimecode(nextSec)} · Scene ${String(draft.cues.length + 1).padStart(2, "0")}`,
        text: "",
      },
    ]);
  };

  const handleRemoveCue = (idx: number) => {
    updateField(
      "cues",
      draft.cues.filter((_, i) => i !== idx)
    );
  };

  const handleUpdateProvenance = (idx: number, patch: Partial<ProvenanceStep>) => {
    const next = draft.provenance.map((p, i) => (i === idx ? { ...p, ...patch } : p));
    updateField("provenance", next);
  };

  const handleAddProvenance = () => {
    updateField("provenance", [
      ...draft.provenance,
      {
        layer: "",
        models: "",
        direction: "",
        humanEdit: "",
      },
    ]);
  };

  const handleRemoveProvenance = (idx: number) => {
    updateField(
      "provenance",
      draft.provenance.filter((_, i) => i !== idx)
    );
  };

  const handleRevertAndClose = () => {
    const reverted = structuredClone(snapshotRef.current);
    setDraft(reverted);
    onRevertPreview(reverted);
    onClose();
  };

  if (!mounted) return null;

  return (
    <div
      className="overlay-backdrop"
      data-state={state}
      role="dialog"
      aria-modal="true"
      aria-label="Studio Drop Builder"
      onTransitionEnd={onTransitionEnd}
      onAnimationEnd={onAnimationEnd}
      onClick={() => {
        onSaveRelease(draft);
        onClose();
      }}
    >
      <aside className="liquid-glass-overlay drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2 className="section-heading" style={{ fontSize: "1.12rem" }}>
              Studio Drop Builder
            </h2>
            <span style={{ fontSize: "0.82rem", color: "var(--fg-soft)" }}>
              {isSupabaseConfigured
                ? "Edits preview live and save to Supabase cloud storage."
                : "Edits preview live on the page in real time."}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="liquid-glass btn-glass-pill" onClick={handleCreateNewBlank}>
              New Blank
            </button>
            <button
              type="button"
              className="liquid-glass-circle icon-circle-sm"
              onClick={() => {
                onSaveRelease(draft);
                onClose();
              }}
              aria-label="Close builder"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {/* YouTube Auto-fill */}
          <div className="field-group">
            <div className="field-label-row">
              <InfoTip
                label="YouTube Auto-Fill"
                text="Paste any YouTube video or trailer link and click Auto-Fill to pull its title, cover art, runtime, scene chapters, credits, and links."
              />
              <label className="field-label" htmlFor="builder-yt">
                YouTube Video / Trailer URL (optional)
              </label>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="builder-yt"
                type="url"
                className="input-pill"
                style={{ flex: 1 }}
                placeholder="https://www.youtube.com/watch?v=..."
                value={draft.youtubeUrl || ""}
                onChange={(e) => updateField("youtubeUrl", e.target.value)}
              />
              <button
                type="button"
                className="liquid-glass btn-glass-pill"
                disabled={fetchingYt}
                onClick={() => void handleFetchYouTube()}
              >
                <Sparkles size={13} />
                <span>{fetchingYt ? "Fetching..." : "Auto-Fill"}</span>
              </button>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <div className="field-label-split">
                <label className="field-label" htmlFor="builder-title">
                  Release Title
                </label>
                <span
                  className={`field-char-count tabular ${
                    [...draft.title].length >= MAX_TITLE_LENGTH ? "is-limit" : ""
                  }`}
                  aria-live="polite"
                >
                  {[...draft.title].length}/{MAX_TITLE_LENGTH}
                </span>
              </div>
              <input
                id="builder-title"
                type="text"
                className="input-pill"
                maxLength={MAX_TITLE_LENGTH}
                placeholder="e.g. Komorebi Signal"
                value={draft.title}
                onChange={(e) => updateField("title", e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="builder-kind">
                Format
              </label>
              <select
                id="builder-kind"
                className="select-pill"
                value={draft.kind}
                onChange={(e) => updateField("kind", e.target.value as ReleaseKind)}
              >
                <option value="Short Film + OST">Short Film + OST</option>
                <option value="Music Single">Music Single</option>
                <option value="Episodic Teaser">Episodic Teaser</option>
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <div className="field-label-row">
                <InfoTip
                  label="Catalog Number"
                  text="Your studio tracking code for this drop (for example, TMD-004 means release #4). Printed on the cover sleeve, catalog card, and press kit."
                />
                <label className="field-label" htmlFor="builder-cat">
                  Catalog Number
                </label>
              </div>
              <input
                id="builder-cat"
                type="text"
                className="input-pill tabular"
                placeholder="e.g. TMD-005"
                value={draft.catalogNo}
                onChange={(e) => updateField("catalogNo", e.target.value)}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <InfoTip
                  label="Italic Serif Word"
                  text="One word from your title that switches to slanted serif lettering on the big hero headline (for example, 'Komorebi' in Komorebi Signal)."
                />
                <label className="field-label" htmlFor="builder-italic">
                  Italic Serif Word (from title)
                </label>
              </div>
              <input
                id="builder-italic"
                type="text"
                className="input-pill"
                maxLength={MAX_TITLE_LENGTH}
                placeholder="Word from title"
                value={draft.italicWord || ""}
                onChange={(e) => updateField("italicWord", e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <div className="field-label-row">
                <InfoTip
                  label="Runtime Label"
                  text="The formatted length shown on badges and press cards (for example, 02:48 means 2 minutes and 48 seconds)."
                />
                <label className="field-label" htmlFor="builder-runtime">
                  Runtime Label
                </label>
              </div>
              <input
                id="builder-runtime"
                type="text"
                className="input-pill tabular"
                placeholder="e.g. 02:48"
                value={draft.runtimeLabel}
                onChange={(e) => updateField("runtimeLabel", e.target.value)}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <InfoTip
                  label="FPS / Aspect Stamp"
                  text="For films: frame rate and screen shape (like 24 FPS · 16:9 or 2.39:1 widescreen). For music singles: tempo and key (like 94 BPM · D MAJ)."
                />
                <label className="field-label" htmlFor="builder-aspect">
                  FPS / Aspect Stamp
                </label>
              </div>
              <input
                id="builder-aspect"
                type="text"
                className="input-pill tabular"
                placeholder="e.g. 24 FPS · 16:9"
                value={draft.aspectLabel}
                onChange={(e) => updateField("aspectLabel", e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="builder-subtitle">
              Subtitle
            </label>
            <input
              id="builder-subtitle"
              type="text"
              className="input-pill"
              placeholder="Short one-line tagline"
              value={draft.subtitle}
              onChange={(e) => updateField("subtitle", e.target.value)}
            />
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <InfoTip
                label="Logline / Release Notes"
                text="A 1–2 sentence pitch describing the story, mood, or sound. Shown below the cover sleeve and on your Press Sheet."
              />
              <label className="field-label" htmlFor="builder-logline">
                Logline / Release Notes
              </label>
            </div>
            <textarea
              id="builder-logline"
              rows={3}
              className="textarea-box"
              placeholder="Describe the story, mood, or sound in 1–2 sentences..."
              value={draft.logline}
              onChange={(e) => updateField("logline", e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="builder-cover">
              Cover Artwork URL or Upload Image
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="builder-cover"
                type="text"
                className="input-pill"
                style={{ flex: 1 }}
                placeholder="https://... or upload image"
                value={draft.coverUrl}
                onChange={(e) => updateField("coverUrl", e.target.value)}
              />
              <label
                className="liquid-glass btn-glass-pill"
                style={{ cursor: uploadingCover ? "wait" : "pointer" }}
              >
                <Upload size={13} />
                <span>{uploadingCover ? "Uploading..." : "Upload"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploadingCover}
                  onChange={(e) => void handleCoverUpload(e)}
                />
              </label>
            </div>
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <InfoTip
                label="Audio Source & Stem Synth"
                text="Optional MP3 or WAV audio file. Leave blank to use the built-in 3-stem synthesizer so listeners can solo and mix layers."
              />
              <label className="field-label" htmlFor="builder-audio-url">
                External Audio URL or Upload File (blank uses live Stem Synth)
              </label>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="builder-audio-url"
                type="url"
                className="input-pill"
                style={{ flex: 1 }}
                placeholder="https://.../track.mp3"
                value={draft.audio.audioUrl || ""}
                onChange={(e) =>
                  updateField("audio", {
                    ...draft.audio,
                    audioUrl: e.target.value.trim() || undefined,
                  })
                }
                onBlur={() => void handleAudioUrlBlur()}
              />
              <label
                className="liquid-glass btn-glass-pill"
                style={{ cursor: uploadingAudio ? "wait" : "pointer" }}
              >
                <Upload size={13} />
                <span>{uploadingAudio ? "Uploading..." : "Upload"}</span>
                <input
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  disabled={uploadingAudio}
                  onChange={(e) => void handleAudioUpload(e)}
                />
              </label>
            </div>
          </div>

          <div className="form-grid-3">
            <div className="field-group">
              <label className="field-label" htmlFor="builder-duration">
                Duration (sec)
              </label>
              <input
                id="builder-duration"
                type="number"
                min={5}
                max={3600}
                className="input-pill tabular"
                placeholder="e.g. 120"
                value={draft.audio.durationSec > 0 ? draft.audio.durationSec : ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    pushLive({
                      ...draft,
                      runtimeLabel: "",
                      audio: { ...draft.audio, durationSec: 0 },
                    });
                    return;
                  }
                  const parsed = Number(raw);
                  if (!Number.isFinite(parsed) || parsed < 0) return;
                  const sec = Math.min(3600, Math.round(parsed));
                  pushLive({
                    ...draft,
                    runtimeLabel: sec > 0 ? formatTimecode(sec) : "",
                    audio: { ...draft.audio, durationSec: sec },
                  });
                }}
                onBlur={() => {
                  if (draft.audio.durationSec > 0 && draft.audio.durationSec < 5) {
                    pushLive({
                      ...draft,
                      runtimeLabel: formatTimecode(5),
                      audio: { ...draft.audio, durationSec: 5 },
                    });
                  }
                }}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <InfoTip
                  label="BPM"
                  text="Beats per minute (tempo). Sets the speed of the built-in stem player and appears on music press cards."
                />
                <label className="field-label" htmlFor="builder-bpm">
                  BPM
                </label>
              </div>
              <input
                id="builder-bpm"
                type="number"
                min={40}
                max={200}
                className="input-pill tabular"
                placeholder="e.g. 84"
                value={draft.audio.bpm > 0 ? draft.audio.bpm : ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    updateField("audio", { ...draft.audio, bpm: 0 });
                    return;
                  }
                  const parsed = Number(raw);
                  if (!Number.isFinite(parsed) || parsed < 0) return;
                  updateField("audio", { ...draft.audio, bpm: Math.min(200, Math.round(parsed)) });
                }}
                onBlur={() => {
                  if (draft.audio.bpm > 0 && draft.audio.bpm < 40) {
                    updateField("audio", { ...draft.audio, bpm: 40 });
                  }
                }}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <InfoTip
                  label="Musical Key"
                  text="The harmonic scale of the track (such as F#m9 or Dmaj9), shown on the stage header and press sheet."
                />
                <label className="field-label" htmlFor="builder-key">
                  Musical Key
                </label>
              </div>
              <input
                id="builder-key"
                type="text"
                className="input-pill tabular"
                placeholder="e.g. F#m9"
                value={draft.audio.musicalKey}
                onChange={(e) =>
                  updateField("audio", { ...draft.audio, musicalKey: e.target.value })
                }
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="builder-spotify">
                Spotify Link (optional)
              </label>
              <input
                id="builder-spotify"
                type="url"
                className="input-pill"
                value={draft.links.spotify || ""}
                onChange={(e) =>
                  updateField("links", { ...draft.links, spotify: e.target.value })
                }
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="builder-apple">
                Apple Music Link (optional)
              </label>
              <input
                id="builder-apple"
                type="url"
                className="input-pill"
                value={draft.links.appleMusic || ""}
                onChange={(e) =>
                  updateField("links", { ...draft.links, appleMusic: e.target.value })
                }
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="builder-soundcloud">
                SoundCloud Link (optional)
              </label>
              <input
                id="builder-soundcloud"
                type="url"
                className="input-pill"
                value={draft.links.soundCloud || ""}
                onChange={(e) =>
                  updateField("links", { ...draft.links, soundCloud: e.target.value })
                }
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="builder-discord">
                Discord Link (optional)
              </label>
              <input
                id="builder-discord"
                type="url"
                className="input-pill"
                value={draft.links.discord || ""}
                onChange={(e) =>
                  updateField("links", { ...draft.links, discord: e.target.value })
                }
              />
            </div>
          </div>

          {/* Credits Editor */}
          <div className="liquid-glass builder-details">
            <button
              type="button"
              className="accordion-trigger"
              aria-expanded={creditsOpen}
              onClick={() => setCreditsOpen((o) => !o)}
            >
              <span className="field-label">Credits ({draft.credits.length})</span>
              <ChevronDown size={15} className="accordion-chevron" aria-hidden="true" />
            </button>
            <SmoothCollapse open={creditsOpen} exitMs={200}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 10 }}>
                {draft.credits.map((credit, idx) => (
                  <div key={idx} className="builder-row-with-remove">
                    <div className="form-grid-2" style={{ flex: 1 }}>
                      <input
                        type="text"
                        className="input-pill"
                        placeholder="Role (e.g. Director)"
                        value={credit.role}
                        aria-label={`Credit role ${idx + 1}`}
                        onChange={(e) => handleUpdateCredit(idx, { role: e.target.value })}
                      />
                      <input
                        type="text"
                        className="input-pill"
                        placeholder="Name"
                        value={credit.name}
                        aria-label={`Credit name ${idx + 1}`}
                        onChange={(e) => handleUpdateCredit(idx, { name: e.target.value })}
                      />
                    </div>
                    <button
                      type="button"
                      className="liquid-glass-circle icon-circle-sm"
                      onClick={() => handleRemoveCredit(idx)}
                      aria-label={`Remove credit ${idx + 1}`}
                      title="Remove credit"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                <div>
                  <button
                    type="button"
                    className="liquid-glass btn-glass-pill"
                    onClick={handleAddCredit}
                  >
                    <Plus size={13} />
                    <span>Add Credit</span>
                  </button>
                </div>
              </div>
            </SmoothCollapse>
          </div>

          {/* Cues Editor */}
          <div className="liquid-glass builder-details">
            <div className="accordion-head">
              <InfoTip
                label="Scene / Lyric Cues"
                text="Timestamped story beats, film chapters, or lyric lines synced to the playback scrubber and Screening Room captions."
              />
              <button
                type="button"
                className="accordion-trigger"
                aria-expanded={cuesOpen}
                onClick={() => setCuesOpen((o) => !o)}
              >
                <span className="field-label">Scene / Lyric Cues ({draft.cues.length})</span>
                <ChevronDown size={15} className="accordion-chevron" aria-hidden="true" />
              </button>
            </div>
            <SmoothCollapse open={cuesOpen} exitMs={200}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 10 }}>
                {draft.cues.map((cue, idx) => (
                  <div key={idx} className="builder-row-with-remove">
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                      <div className="form-grid-2">
                        <input
                          type="text"
                          className="input-pill tabular"
                          value={cue.label}
                          aria-label={`Cue label ${idx + 1}`}
                          onChange={(e) => handleUpdateCue(idx, { label: e.target.value })}
                        />
                        <input
                          type="number"
                          min={0}
                          max={draft.audio.durationSec}
                          className="input-pill tabular"
                          value={cue.timeSec}
                          aria-label={`Cue time ${idx + 1}`}
                          onChange={(e) =>
                            handleUpdateCue(idx, { timeSec: Number(e.target.value) || 0 })
                          }
                        />
                      </div>
                      <input
                        type="text"
                        className="input-pill"
                        placeholder="What happens in this scene or lyric line?"
                        value={cue.text}
                        aria-label={`Cue text ${idx + 1}`}
                        onChange={(e) => handleUpdateCue(idx, { text: e.target.value })}
                      />
                    </div>
                    <button
                      type="button"
                      className="liquid-glass-circle icon-circle-sm"
                      onClick={() => handleRemoveCue(idx)}
                      aria-label={`Remove cue ${idx + 1}`}
                      title="Remove cue"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                <div>
                  <button
                    type="button"
                    className="liquid-glass btn-glass-pill"
                    onClick={handleAddCue}
                  >
                    <Plus size={13} />
                    <span>Add Cue</span>
                  </button>
                </div>
              </div>
            </SmoothCollapse>
          </div>

          {/* AI Provenance Stack Editor */}
          <div className="liquid-glass builder-details">
            <div className="accordion-head">
              <InfoTip
                label="AI Provenance Stack"
                text="A transparent breakdown of which AI tools assisted each stage and what a human artist edited or finished by hand."
              />
              <button
                type="button"
                className="accordion-trigger"
                aria-expanded={provenanceOpen}
                onClick={() => setProvenanceOpen((o) => !o)}
              >
                <span className="field-label">AI Provenance Stack ({draft.provenance.length})</span>
                <ChevronDown size={15} className="accordion-chevron" aria-hidden="true" />
              </button>
            </div>
            <SmoothCollapse open={provenanceOpen} exitMs={200}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 10 }}>
                {draft.provenance.map((step, idx) => (
                  <div key={idx} className="builder-row-with-remove">
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                      <div className="form-grid-2">
                        <input
                          type="text"
                          className="input-pill"
                          value={step.layer}
                          aria-label={`Provenance layer ${idx + 1}`}
                          placeholder="Layer"
                          onChange={(e) => handleUpdateProvenance(idx, { layer: e.target.value })}
                        />
                        <input
                          type="text"
                          className="input-pill"
                          value={step.models}
                          aria-label={`Provenance models ${idx + 1}`}
                          placeholder="Models / Tools"
                          onChange={(e) => handleUpdateProvenance(idx, { models: e.target.value })}
                        />
                      </div>
                      <input
                        type="text"
                        className="input-pill"
                        value={step.direction}
                        aria-label={`Provenance direction ${idx + 1}`}
                        placeholder="Creative direction"
                        onChange={(e) =>
                          handleUpdateProvenance(idx, { direction: e.target.value })
                        }
                      />
                      <input
                        type="text"
                        className="input-pill"
                        value={step.humanEdit}
                        aria-label={`Provenance human edit ${idx + 1}`}
                        placeholder="Human post-production edit"
                        onChange={(e) =>
                          handleUpdateProvenance(idx, { humanEdit: e.target.value })
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="liquid-glass-circle icon-circle-sm"
                      onClick={() => handleRemoveProvenance(idx)}
                      aria-label={`Remove provenance step ${idx + 1}`}
                      title="Remove provenance step"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                <div>
                  <button
                    type="button"
                    className="liquid-glass btn-glass-pill"
                    onClick={handleAddProvenance}
                  >
                    <Plus size={13} />
                    <span>Add AI Layer</span>
                  </button>
                </div>
              </div>
            </SmoothCollapse>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
            <button
              type="button"
              className="liquid-glass btn-glass-pill"
              onClick={handleRevertAndClose}
            >
              <RotateCcw size={13} />
              <span>Revert Changes</span>
            </button>
            {!isDefaultRelease && (
              <button
                type="button"
                className="liquid-glass btn-glass-pill"
                onClick={() => {
                  onDeleteRelease(draft.id);
                  onClose();
                }}
              >
                <Trash2 size={13} />
                <span>Delete Drop</span>
              </button>
            )}
            <button
              type="button"
              className="liquid-glass btn-glass-pill"
              onClick={() => {
                onResetAllDefaults();
                onClose();
              }}
            >
              <span>Reset Studio Catalog</span>
            </button>
          </div>
        </div>

        <div className="drawer-footer">
          <button type="button" className="liquid-glass btn-glass-pill" onClick={handleExportJson}>
            <Download size={14} />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            className="liquid-glass btn-glass-pill"
            onClick={() => void handleCopyShareUrl()}
          >
            <Link2 size={14} />
            <span>Copy Share URL</span>
          </button>
          <button
            type="button"
            className="btn-white-pill"
            onClick={() => {
              onSaveRelease(draft);
              const label = draft.title.trim() || "Unnamed";
              onNotify(
                isSupabaseConfigured
                  ? `Saved "${label}" to Supabase Studio Catalog.`
                  : `Saved "${label}" to your local Studio Catalog.`
              );
              onClose();
            }}
          >
            <span>Done &amp; Save</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
