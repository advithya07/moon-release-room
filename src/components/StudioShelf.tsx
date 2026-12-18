import { Disc3, Plus, Trash2 } from "lucide-react";
import type { ReleaseItem } from "../types/release";
import { getReleaseSourceTag, isEmptyDraftRelease } from "../utils/shareState";

interface StudioShelfProps {
  releases: ReleaseItem[];
  activeReleaseId: string;
  defaultIds?: Set<string>;
  onSelect: (id: string) => void;
  onDelete?: (id: string) => void;
  onClearEmptyDrafts?: () => void;
  onNewDrop?: () => void;
}

export function StudioShelf({
  releases,
  activeReleaseId,
  defaultIds,
  onSelect,
  onDelete,
  onClearEmptyDrafts,
  onNewDrop,
}: StudioShelfProps) {
  const canDelete = Boolean(onDelete) && releases.length > 1;
  const emptyDraftCount = releases.filter(
    (r) => isEmptyDraftRelease(r) && !(defaultIds?.has(r.id) ?? false)
  ).length;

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
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {emptyDraftCount > 0 && onClearEmptyDrafts && releases.length > emptyDraftCount && (
            <button
              type="button"
              className="liquid-glass btn-glass-pill"
              onClick={onClearEmptyDrafts}
            >
              <Trash2 size={13} />
              <span>Clear {emptyDraftCount} Empty</span>
            </button>
          )}
          {onNewDrop && (
            <button type="button" className="liquid-glass btn-glass-pill" onClick={onNewDrop}>
              <Plus size={13} />
              <span>Drop Builder</span>
            </button>
          )}
        </div>
      </div>

      <div className="shelf-grid">
        {releases.map((rel) => {
          const current = rel.id === activeReleaseId;
          const sourceTag = getReleaseSourceTag(rel);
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
                <div style={{ minWidth: 0, flex: 1, paddingRight: canDelete ? 26 : 0 }}>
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
              {canDelete && onDelete && (
                <button
                  type="button"
                  className={`shelf-delete-btn ${current ? "is-on-light" : ""}`}
                  onClick={() => onDelete(rel.id)}
                  aria-label={`Remove ${rel.title.trim() || "Unnamed"}`}
                  title="Remove drop"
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
