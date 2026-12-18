import { useState } from "react";
import { Check, Download, FileText, Plus, Share2, Trash2 } from "lucide-react";
import type { ReleaseItem, ReviewCategory, ReviewPin } from "../types/release";
import { formatTimecode } from "../utils/shareState";
import { InfoTip } from "./InfoTip";

interface ReviewPanelProps {
  release: ReleaseItem;
  pins: ReviewPin[];
  draftTimestamp: number;
  onDraftTimestampChange: (sec: number) => void;
  onAddPin: (pin: Omit<ReviewPin, "id" | "createdAt">) => void;
  onTogglePinStatus: (id: string) => void;
  onDeletePin: (id: string) => void;
  onJumpToTime: (sec: number) => void;
  onExportMarkdown: () => Promise<boolean>;
  onDownloadMarkdown: () => void;
  onCopyReviewLink: () => Promise<void>;
}

const CATEGORIES: ReviewCategory[] = ["Visuals", "Audio Mix", "Pacing", "AI Artifact", "Copy"];

export function ReviewPanel({
  release,
  pins,
  draftTimestamp,
  onDraftTimestampChange,
  onAddPin,
  onTogglePinStatus,
  onDeletePin,
  onJumpToTime,
  onExportMarkdown,
  onDownloadMarkdown,
  onCopyReviewLink,
}: ReviewPanelProps) {
  const [filter, setFilter] = useState<"All" | "Open" | "Resolved">("All");
  const [category, setCategory] = useState<ReviewCategory>("Visuals");
  const [author, setAuthor] = useState(() => {
    try {
      return localStorage.getItem("tmd_reviewer_name_v1") || "Studio";
    } catch {
      return "Studio";
    }
  });
  const [note, setNote] = useState("");
  const [copiedMd, setCopiedMd] = useState(false);

  const visiblePins = [...pins]
    .filter((p) => (filter === "All" ? true : p.status === filter))
    .sort((a, b) => a.timestampSec - b.timestampSec);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = note.trim();
    if (!cleaned) return;
    onAddPin({
      releaseId: release.id,
      timestampSec: Number(draftTimestamp.toFixed(1)),
      category,
      author: author.trim() || "Studio",
      note: cleaned,
      status: "Open",
    });
    setNote("");
  };

  return (
    <section
      id="team-review"
      className="liquid-glass glass-panel"
      aria-label="Frame-Accurate Team Review"
    >
      <div className="panel-head-row">
        <div>
          <h2 className="section-heading">Frame-Accurate Team Review</h2>
          <span style={{ fontSize: "0.86rem", color: "var(--fg-soft)" }}>
            Click the Cinema timeline or press N to pin a note at an exact second.
          </span>
        </div>

        <div className="review-actions">
          <div className="liquid-glass segmented-strip" role="group" aria-label="Filter notes">
            {(["All", "Open", "Resolved"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`seg-btn ${filter === tab ? "is-active" : ""}`}
                onClick={() => setFilter(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="field-label-row">
            <InfoTip
              label="Markdown Review Export"
              text="Copies or downloads all review notes as a clean .md checklist with timecodes, categories, and status for Notion or GitHub."
            />
            <button
              type="button"
              className="liquid-glass btn-glass-pill"
              onClick={async () => {
                const ok = await onExportMarkdown();
                if (ok) {
                  setCopiedMd(true);
                  setTimeout(() => setCopiedMd(false), 1800);
                }
              }}
            >
              {copiedMd ? <Check size={14} /> : <FileText size={14} />}
              <span>{copiedMd ? "Copied Markdown" : "Copy Markdown"}</span>
            </button>
          </div>

          <button
            type="button"
            className="liquid-glass btn-glass-pill"
            onClick={onDownloadMarkdown}
          >
            <Download size={14} />
            <span>Save .md</span>
          </button>

          <div className="field-label-row">
            <InfoTip
              label="Share Review Link"
              text="Copies a direct URL with this release and all open or resolved review pins embedded so teammates see the same notes."
            />
            <button
              type="button"
              className="liquid-glass btn-glass-pill"
              onClick={() => void onCopyReviewLink()}
            >
              <Share2 size={14} />
              <span>Share Review Link</span>
            </button>
          </div>
        </div>
      </div>

      <form className="review-form" onSubmit={handleSubmit}>
        <div className="field-group review-field">
          <div className="field-label-row">
            <InfoTip
              label="Pin Timestamp (sec)"
              text="Exact second in the film or track where this note attaches. Click the timeline scrubber above or press N during playback to fill it automatically."
            />
            <label className="field-label" htmlFor="review-pin-time">
              Time (s)
            </label>
          </div>
          <input
            id="review-pin-time"
            type="number"
            step="0.1"
            min={0}
            max={release.audio.durationSec}
            className="input-pill tabular"
            value={Number(draftTimestamp.toFixed(1))}
            onChange={(e) => onDraftTimestampChange(Number(e.target.value) || 0)}
            aria-label="Timestamp in seconds"
          />
        </div>

        <div className="field-group review-field">
          <div className="field-label-row">
            <InfoTip
              label="Feedback Category"
              text="Tags what the note covers (Visuals, Audio Mix, Pacing, AI Artifact, or Copy) so your team can sort edits quickly."
            />
            <label className="field-label" htmlFor="review-pin-category">
              Category
            </label>
          </div>
          <select
            id="review-pin-category"
            className="select-pill"
            value={category}
            onChange={(e) => setCategory(e.target.value as ReviewCategory)}
            aria-label="Note category"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group review-field">
          <div className="field-label-row">
            <InfoTip
              label="Reviewer Name"
              text="Name shown on the note (defaults to Studio). Saved in this browser so you do not have to re-type it."
            />
            <label className="field-label" htmlFor="review-pin-author">
              Reviewer
            </label>
          </div>
          <input
            id="review-pin-author"
            type="text"
            className="input-pill"
            placeholder="Name"
            value={author}
            onChange={(e) => {
              setAuthor(e.target.value);
              try {
                localStorage.setItem("tmd_reviewer_name_v1", e.target.value);
              } catch {
                // Ignore storage quota errors
              }
            }}
            aria-label="Reviewer name"
          />
        </div>

        <div className="field-group review-field review-field-note">
          <div className="field-label-row">
            <InfoTip
              label="Review Note"
              text="Describe what works or needs adjusting at this moment. Adding a pin drops a clickable dot directly on the playback timeline."
            />
            <label className="field-label" htmlFor="review-pin-note">
              Note
            </label>
          </div>
          <input
            id="review-pin-note"
            type="text"
            className="input-pill"
            placeholder={`Write note for ${formatTimecode(draftTimestamp, true)}...`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label="Review note"
          />
        </div>

        <button type="submit" className="btn-white-pill">
          <Plus size={14} />
          <span>Add Pin</span>
        </button>
      </form>

      {visiblePins.length === 0 ? (
        <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--fg-soft)" }}>
          No {filter === "All" ? "" : `${filter.toLowerCase()} `}review pins for{" "}
          {release.title.trim() || "this drop"} yet.
        </p>
      ) : (
        <div className="pin-list">
          {visiblePins.map((pin) => (
            <article key={pin.id} className="liquid-glass pin-card">
              <div className="pin-card-top">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className="pin-time-btn"
                    onClick={() => onJumpToTime(pin.timestampSec)}
                    title="Seek playback to this timestamp"
                  >
                    {formatTimecode(pin.timestampSec, true)}
                  </button>
                  <span className="tabular" style={{ fontSize: "0.74rem", color: "var(--fg-soft)" }}>
                    {pin.category}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    className={`pin-status-btn ${pin.status === "Resolved" ? "is-resolved" : ""}`}
                    onClick={() => onTogglePinStatus(pin.id)}
                  >
                    {pin.status === "Resolved" && <Check size={12} />}
                    <span>{pin.status}</span>
                  </button>
                  <button
                    type="button"
                    className="liquid-glass-circle icon-circle-sm"
                    style={{ width: 28, height: 28 }}
                    onClick={() => onDeletePin(pin.id)}
                    aria-label="Delete review note"
                    title="Delete pin"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              <p style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.5 }}>{pin.note}</p>
              <span className="tabular" style={{ fontSize: "0.74rem", color: "var(--fg-muted)" }}>
                by {pin.author}
              </span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
