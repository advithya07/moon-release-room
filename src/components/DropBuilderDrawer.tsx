import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, Link2, RotateCcw, Sparkles, Trash2, Upload, X } from "lucide-react";
import { usePresence } from "../hooks/usePresence";
import type { CreditItem, ReleaseItem, ReleaseKind, TimelineCue } from "../types/release";
import {
  copyToClipboard,
  downloadTextFile,
  encodeSharePayload,
  fetchYouTubeOEmbed,
  sanitizeReleaseForShare,
} from "../utils/shareState";
import { SmoothCollapse } from "./SmoothCollapse";

interface DropBuilderDrawerProps {
  open: boolean;
  activeRelease: ReleaseItem;
  isDefaultRelease: boolean;
  onLivePreview: (release: ReleaseItem) => void;
  onSaveRelease: (release: ReleaseItem) => void;
  onRevertPreview: (snapshot: ReleaseItem) => void;
  onDeleteRelease: (id: string) => void;
  onResetAllDefaults: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function compressImageToDataUrl(file: File, maxDim = 960): Promise<string> {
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
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function DropBuilderDrawer({
  open,
  activeRelease,
  isDefaultRelease,
  onLivePreview,
  onSaveRelease,
  onRevertPreview,
  onDeleteRelease,
  onResetAllDefaults,
  onClose,
  onNotify,
}: DropBuilderDrawerProps) {
  const { mounted, state, onTransitionEnd, onAnimationEnd } = usePresence(open, 360);
  const snapshotRef = useRef<ReleaseItem>(structuredClone(activeRelease));
  const [draft, setDraft] = useState<ReleaseItem>(() => structuredClone(activeRelease));
  const [fetchingYt, setFetchingYt] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [cuesOpen, setCuesOpen] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const cloned = structuredClone(activeRelease);
      snapshotRef.current = cloned;
      setDraft(structuredClone(cloned));
      setCreditsOpen(false);
      setCuesOpen(false);
    }
    wasOpenRef.current = open;
  }, [open, activeRelease]);

  const pushLive = (next: ReleaseItem) => {
    setDraft(next);
    onLivePreview(next);
  };

  const updateField = <K extends keyof ReleaseItem>(key: K, value: ReleaseItem[K]) => {
    pushLive({ ...draft, [key]: value });
  };

  const handleFetchYouTube = async () => {
    const raw = draft.youtubeUrl?.trim() || "";
    if (!raw) {
      onNotify("Paste a YouTube video URL first (watch?v=... or youtu.be/...).");
      return;
    }
    setFetchingYt(true);
    const info = await fetchYouTubeOEmbed(raw);
    setFetchingYt(false);
    if (!info) {
      onNotify("Use a single YouTube video URL (watch?v=... or youtu.be/...), not a channel link.");
      return;
    }
    const updated: ReleaseItem = {
      ...draft,
      title: info.title || draft.title,
      coverUrl: info.thumbnailUrl || draft.coverUrl,
      links: { ...draft.links, youtube: raw },
      credits: info.author
        ? [{ role: "Channel / Studio", name: info.author }, ...draft.credits.slice(1)]
        : draft.credits,
    };
    pushLive(updated);
    if (info.metadataLoaded) {
      onNotify(`Loaded "${info.title}" and thumbnail from YouTube.`);
    } else {
      onNotify("Loaded YouTube embed and thumbnail; title lookup was blocked offline.");
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      updateField("coverUrl", dataUrl);
      onNotify("Updated cover artwork from local image.");
    } catch {
      onNotify("Could not read that image file. Try a PNG or JPG.");
    }
  };

  const handleCreateNewBlank = () => {
    const id = `studio-drop-${Date.now().toString().slice(-4)}`;
    const fresh: ReleaseItem = {
      ...structuredClone(activeRelease),
      id,
      slug: id,
      catalogNo: "TMD-NEW",
      title: "Untitled Studio Drop",
      italicWord: "Studio",
      subtitle: "Fresh cut from The Moon Devs edit room",
      youtubeUrl: "",
      audio: {
        ...structuredClone(activeRelease.audio),
        audioUrl: "",
      },
      releaseDate: new Date().toISOString().slice(0, 10),
    };
    snapshotRef.current = structuredClone(fresh);
    pushLive(fresh);
    onNotify("Started a new blank release draft.");
  };

  const handleCopyShareUrl = async () => {
    const slug =
      draft.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "custom-release";
    const ready: ReleaseItem = { ...draft, slug };
    const { release: safeRelease, strippedInlineCover } = sanitizeReleaseForShare(ready);
    const token = encodeSharePayload({ release: safeRelease });
    const url = `${window.location.origin}${window.location.pathname}#drop=${token}`;
    onSaveRelease(ready);
    const copied = await copyToClipboard(url);
    if (copied) {
      onNotify(
        strippedInlineCover
          ? "Saved & copied share URL (local uploaded image stays on this device)."
          : "Saved release and copied shareable URL."
      );
    } else {
      window.location.hash = `drop=${token}`;
      onNotify("Saved release and updated the address bar URL so you can copy it.");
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

  const handleUpdateCue = (idx: number, patch: Partial<TimelineCue>) => {
    const next = draft.cues.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    updateField("cues", next);
  };

  const handleRevertAndClose = () => {
    onRevertPreview(snapshotRef.current);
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
              Edits preview live on the page in real time.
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
            <label className="field-label" htmlFor="builder-yt">
              YouTube Video / Trailer URL (optional)
            </label>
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
              <label className="field-label" htmlFor="builder-title">
                Release Title
              </label>
              <input
                id="builder-title"
                type="text"
                className="input-pill"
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
              <label className="field-label" htmlFor="builder-cat">
                Catalog Number
              </label>
              <input
                id="builder-cat"
                type="text"
                className="input-pill tabular"
                value={draft.catalogNo}
                onChange={(e) => updateField("catalogNo", e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="builder-italic">
                Italic Serif Word (from title)
              </label>
              <input
                id="builder-italic"
                type="text"
                className="input-pill"
                value={draft.italicWord || ""}
                onChange={(e) => updateField("italicWord", e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="builder-runtime">
                Runtime Label
              </label>
              <input
                id="builder-runtime"
                type="text"
                className="input-pill tabular"
                value={draft.runtimeLabel}
                onChange={(e) => updateField("runtimeLabel", e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="builder-aspect">
                FPS / Aspect Stamp
              </label>
              <input
                id="builder-aspect"
                type="text"
                className="input-pill tabular"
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
              value={draft.subtitle}
              onChange={(e) => updateField("subtitle", e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="builder-logline">
              Logline / Release Notes
            </label>
            <textarea
              id="builder-logline"
              rows={3}
              className="textarea-box"
              value={draft.logline}
              onChange={(e) => updateField("logline", e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="builder-cover">
              Cover Artwork URL or Local Image
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="builder-cover"
                type="text"
                className="input-pill"
                style={{ flex: 1 }}
                value={draft.coverUrl}
                onChange={(e) => updateField("coverUrl", e.target.value)}
              />
              <label className="liquid-glass btn-glass-pill" style={{ cursor: "pointer" }}>
                <Upload size={13} />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => void handleCoverUpload(e)}
                />
              </label>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="builder-audio-url">
              External Audio URL (optional MP3/WAV/OGG; blank uses live Stem Synth)
            </label>
            <input
              id="builder-audio-url"
              type="url"
              className="input-pill"
              placeholder="https://.../track.mp3"
              value={draft.audio.audioUrl || ""}
              onChange={(e) =>
                updateField("audio", { ...draft.audio, audioUrl: e.target.value.trim() || undefined })
              }
            />
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="builder-bpm">
                BPM
              </label>
              <input
                id="builder-bpm"
                type="number"
                min={40}
                max={200}
                className="input-pill tabular"
                value={draft.audio.bpm}
                onChange={(e) =>
                  updateField("audio", { ...draft.audio, bpm: Number(e.target.value) || 84 })
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="builder-key">
                Musical Key
              </label>
              <input
                id="builder-key"
                type="text"
                className="input-pill tabular"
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
                  <div key={idx} className="form-grid-2">
                    <input
                      type="text"
                      className="input-pill"
                      value={credit.role}
                      aria-label={`Credit role ${idx + 1}`}
                      onChange={(e) => handleUpdateCredit(idx, { role: e.target.value })}
                    />
                    <input
                      type="text"
                      className="input-pill"
                      value={credit.name}
                      aria-label={`Credit name ${idx + 1}`}
                      onChange={(e) => handleUpdateCredit(idx, { name: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            </SmoothCollapse>
          </div>

          {/* Cues Editor */}
          <div className="liquid-glass builder-details">
            <button
              type="button"
              className="accordion-trigger"
              aria-expanded={cuesOpen}
              onClick={() => setCuesOpen((o) => !o)}
            >
              <span className="field-label">Scene / Lyric Cues ({draft.cues.length})</span>
              <ChevronDown size={15} className="accordion-chevron" aria-hidden="true" />
            </button>
            <SmoothCollapse open={cuesOpen} exitMs={200}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 10 }}>
                {draft.cues.map((cue, idx) => (
                  <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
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
                      value={cue.text}
                      aria-label={`Cue text ${idx + 1}`}
                      onChange={(e) => handleUpdateCue(idx, { text: e.target.value })}
                    />
                  </div>
                ))}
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
              onNotify(`Saved "${draft.title}" to your local Studio Catalog.`);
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
