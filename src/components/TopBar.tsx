import { Disc3 } from "lucide-react";
import type { ReleaseItem, StudioMode } from "../types/release";

interface TopBarProps {
  releases: ReleaseItem[];
  activeReleaseId: string;
  openPanels: string[];
  onSelectRelease: (id: string) => void;
  onChangeMode: (mode: StudioMode) => void;
  onNavigateSection: (sectionId: string) => void;
  onReturnHome: () => void;
  onOpenBuilder: () => void;
  onOpenPressKit: () => void;
}

export function TopBar({
  releases,
  activeReleaseId,
  openPanels = [],
  onSelectRelease,
  onChangeMode,
  onNavigateSection,
  onReturnHome,
  onOpenBuilder,
  onOpenPressKit,
}: TopBarProps) {
  const creditsOpen = openPanels.includes("credits");
  const catalogOpen = openPanels.includes("catalog");

  return (
    <nav className="hero-nav-wrap" aria-label="Primary studio navigation">
      <div className="liquid-glass hero-nav-pill">
        <div className="nav-left">
          <button
            type="button"
            className="brand-mark"
            onClick={() => {
              onChangeMode("premiere");
              onReturnHome();
            }}
            title="Clear open panels and return to hero"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              width="22"
              height="22"
            >
              <path
                d="M4.21 16.5 A9 9 0 0 1 16.5 4.21"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M16.5 4.21 A9 9 0 0 1 19.79 16.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="2.4 2.3"
              />
              <path
                d="M19.79 16.5 A9 9 0 0 1 4.21 16.5"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeDasharray="0.01 4.7"
              />
              <circle cx="12" cy="12" r="2.5" fill="currentColor" />
            </svg>
            <span>The Moon Devs</span>
          </button>

          <div className="nav-links">
            <button
              type="button"
              className={`nav-link-btn ${creditsOpen ? "is-active" : ""}`}
              aria-pressed={creditsOpen}
              onClick={() => onNavigateSection("credits")}
            >
              Credits
            </button>
            <button
              type="button"
              className={`nav-link-btn ${catalogOpen ? "is-active" : ""}`}
              aria-pressed={catalogOpen}
              onClick={() => onNavigateSection("studio-catalog")}
            >
              Studio Catalog
            </button>
          </div>
        </div>

        <div className="nav-right">
          <label className="liquid-glass nav-select-pill" aria-label="Switch studio release">
            <Disc3 size={13} style={{ marginRight: 6, opacity: 0.75 }} aria-hidden="true" />
            <select
              className="nav-select"
              value={activeReleaseId}
              onChange={(e) => onSelectRelease(e.target.value)}
            >
              {releases.map((rel) => (
                <option key={rel.id} value={rel.id}>
                  {rel.title.trim() || "Untitled Drop"}
                </option>
              ))}
            </select>
          </label>

          <button type="button" className="nav-text-btn" onClick={onOpenBuilder}>
            Drop Builder
          </button>

          <button type="button" className="btn-white-pill" onClick={onOpenPressKit}>
            Press Kit
          </button>
        </div>
      </div>

      <div className="mobile-release-bar">
        <label className="liquid-glass nav-select-pill" aria-label="Switch studio release on mobile">
          <Disc3 size={13} style={{ marginRight: 6, opacity: 0.85 }} aria-hidden="true" />
          <select
            className="nav-select"
            value={activeReleaseId}
            onChange={(e) => onSelectRelease(e.target.value)}
          >
            {releases.map((rel) => (
              <option key={rel.id} value={rel.id}>
                {[rel.catalogNo.trim(), rel.title.trim() || "Untitled Drop"]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            ))}
          </select>
        </label>
      </div>
    </nav>
  );
}
