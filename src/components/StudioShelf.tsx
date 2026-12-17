import { Disc3, Plus, Trash2 } from "lucide-react";
import type { ReleaseItem } from "../types/release";
import { getReleasePlaybackSource } from "../utils/shareState";

interface StudioShelfProps {
  releases: ReleaseItem[];
  activeReleaseId: string;
  defaultIds?: Set<string>;
  onSelect: (id: string) => void;
  onDelete?: (id: string) => void;
  onNewDrop?: () => void;
}

export function StudioShelf({
  releases,
  activeReleaseId,
  defaultIds,
  onSelect,
  onDelete,
  onNewDrop,
}: StudioShelfProps) {
  return (
    <section
      id="studio-catalog"
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
      aria-label="More studio releases"
    >
      <div className="panel-head-row">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h2 className="section-heading">Studio Catalog</h2>
          <span className="tabular" style={{ fontSize: "0.8rem", color: "var(--fg-muted)" }}>
            {releases.length} Releases
          </span>
        </div>
        {onNewDrop && (
          <button type="button" className="liquid-glass btn-glass-pill" onClick={onNewDrop}>
            <Plus size={13} />
            <span>Drop Builder</span>
          </button>
        )}
      </div>

      <div className="shelf-grid">
        {releases.map((rel) => {
          const current = rel.id === activeReleaseId;
          const isCustom = defaultIds ? !defaultIds.has(rel.id) : false;
          const source = getReleasePlaybackSource(rel);
          const sourceTag =
            source === "video"
              ? "Film File"
              : source === "youtube"
                ? "YouTube"
                : source === "audio"
                  ? "Audio Track"
                  : source === "stems"
                    ? "Stem Demo"
                    : "Blank Draft";
          return (
            <div key={rel.id} className="shelf-card-wrap">
              <button
                type="button"
                className={`liquid-glass shelf-card ${current ? "is-current" : ""}`}
                onClick={() => onSelect(rel.id)}
              >
                {rel.coverUrl.trim() ? (
                  <img src={rel.coverUrl} alt="" className="shelf-thumb" />
                ) : (
                  <span className="shelf-thumb shelf-thumb-empty" aria-hidden="true">
                    <Disc3 size={20} style={{ opacity: 0.52 }} />
                  </span>
                )}
                <div style={{ minWidth: 0, flex: 1, paddingRight: isCustom && onDelete ? 22 : 0 }}>
                  <div
                    className="tabular"
                    style={{
                      fontSize: "0.72rem",
                      opacity: current ? 0.72 : 0.65,
                    }}
                  >
                    {[rel.catalogNo.trim(), rel.kind].filter(Boolean).join(" · ")}
                  </div>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: "0.94rem",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {rel.title.trim() || "Unnamed"}
                  </div>
                  <div
                    className="tabular"
                    style={{
                      fontSize: "0.72rem",
                      opacity: current ? 0.72 : 0.65,
                    }}
                  >
                    {[
                      rel.runtimeLabel.trim(),
                      rel.audio.bpm > 0 ? `${rel.audio.bpm} BPM` : "",
                      sourceTag,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              </button>
              {isCustom && onDelete && (
                <button
                  type="button"
                  className={`shelf-delete-btn ${current ? "is-on-light" : ""}`}
                  onClick={() => onDelete(rel.id)}
                  aria-label={`Delete ${rel.title.trim() || "Unnamed"}`}
                  title="Delete custom drop"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
