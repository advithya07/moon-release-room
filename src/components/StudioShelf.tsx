import type { ReleaseItem } from "../types/release";

interface StudioShelfProps {
  releases: ReleaseItem[];
  activeReleaseId: string;
  onSelect: (id: string) => void;
}

export function StudioShelf({ releases, activeReleaseId, onSelect }: StudioShelfProps) {
  return (
    <section
      id="studio-catalog"
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
      aria-label="More studio releases"
    >
      <div className="panel-head-row">
        <h2 className="section-heading">Studio Catalog</h2>
        <span className="tabular" style={{ fontSize: "0.8rem", color: "var(--fg-muted)" }}>
          {releases.length} Releases
        </span>
      </div>

      <div className="shelf-grid">
        {releases.map((rel) => {
          const current = rel.id === activeReleaseId;
          return (
            <button
              key={rel.id}
              type="button"
              className={`liquid-glass shelf-card ${current ? "is-current" : ""}`}
              onClick={() => onSelect(rel.id)}
            >
              <img src={rel.coverUrl} alt="" className="shelf-thumb" />
              <div style={{ minWidth: 0 }}>
                <div
                  className="tabular"
                  style={{
                    fontSize: "0.72rem",
                    opacity: current ? 0.72 : 0.65,
                  }}
                >
                  {rel.catalogNo} · {rel.kind}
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
                  {rel.title}
                </div>
                <div
                  className="tabular"
                  style={{
                    fontSize: "0.72rem",
                    opacity: current ? 0.72 : 0.65,
                  }}
                >
                  {rel.runtimeLabel} · {rel.audio.bpm} BPM
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
