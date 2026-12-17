import { useState } from "react";
import { ArrowUpRight, Check, Code2, Copy, Layers, Link2 } from "lucide-react";
import type { ReleaseItem } from "../types/release";
import {
  buildEmbedSnippet,
  copyToClipboard,
  encodeSharePayload,
  formatAttributionText,
  sanitizeReleaseForShare,
} from "../utils/shareState";
import { SmoothCollapse } from "./SmoothCollapse";
import { InfoTip } from "./InfoTip";

interface CreditsAndLinksProps {
  release: ReleaseItem;
  onCreateShareUrl?: (mode: "drop" | "review") => Promise<string>;
  onNotify: (msg: string) => void;
}

const LINK_LABELS: Array<{ key: keyof ReleaseItem["links"]; label: string }> = [
  { key: "youtube", label: "YouTube Channel & Shorts" },
  { key: "spotify", label: "Stream on Spotify" },
  { key: "appleMusic", label: "Listen on Apple Music" },
  { key: "soundCloud", label: "Listen on SoundCloud" },
  { key: "discord", label: "Join Studio Discord" },
];

export function CreditsAndLinks({ release, onCreateShareUrl, onNotify }: CreditsAndLinksProps) {
  const [inspectAI, setInspectAI] = useState(false);
  const [copiedCredits, setCopiedCredits] = useState(false);

  const activeLinks = LINK_LABELS.filter(({ key }) => Boolean(release.links[key]?.trim()));

  const buildSmartUrl = async () => {
    if (onCreateShareUrl) {
      return onCreateShareUrl("drop");
    }
    const { release: safeRelease } = sanitizeReleaseForShare(release);
    const token = encodeSharePayload({ release: safeRelease });
    return `${window.location.origin}${window.location.pathname}#drop=${token}`;
  };

  const handleCopy = async (value: string, successMsg: string, onOk?: () => void) => {
    const ok = await copyToClipboard(value);
    if (ok) {
      onOk?.();
      onNotify(successMsg);
    } else {
      onNotify(
        "Clipboard permission blocked here. Use Drop Builder -> Export JSON or copy from address bar."
      );
    }
  };

  return (
    <section id="credits-links" className="lower-grid" aria-label="Credits and streaming links">
      {/* Left: Credits + AI Provenance X-Ray */}
      <div className="liquid-glass glass-panel">
        <div className="panel-head-row">
          <h2 className="section-heading">Credits &amp; Craft</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <div className="field-label-row">
              <InfoTip
                label="AI Provenance Stack"
                text="Opens a transparent breakdown showing which AI tools assisted each stage and what a human artist edited by hand."
              />
              <button
                type="button"
                className={`liquid-glass btn-glass-pill ${inspectAI ? "is-active" : ""}`}
                onClick={() => setInspectAI((prev) => !prev)}
              >
                <Layers size={14} />
                <span>{inspectAI ? "Hide AI Stack" : "Inspect AI Stack"}</span>
              </button>
            </div>
            <button
              type="button"
              className="liquid-glass btn-glass-pill"
              onClick={() =>
                void handleCopy(
                  formatAttributionText(release),
                  "Copied YouTube and festival attribution block.",
                  () => {
                    setCopiedCredits(true);
                    setTimeout(() => setCopiedCredits(false), 1800);
                  }
                )
              }
            >
              {copiedCredits ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedCredits ? "Copied" : "Copy Credits"}</span>
            </button>
          </div>
        </div>

        <div className="credits-list">
          {release.credits.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--fg-soft)" }}>
              No credits added yet. Add collaborators in Drop Builder.
            </p>
          ) : (
            release.credits.map((item, idx) => (
              <div key={`${idx}-${item.role}`} className="credit-row">
                <span className="credit-role">{item.role || "Role"}</span>
                <span className="credit-name">{item.name || "—"}</span>
              </div>
            ))
          )}
        </div>

        <SmoothCollapse open={inspectAI} exitMs={210} className="collapse-gap-18">
          <div className="provenance-list" aria-label="AI pipeline provenance">
            {release.provenance.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--fg-soft)" }}>
                No AI provenance layers logged yet.
              </p>
            ) : (
              release.provenance.map((step, idx) => (
                <div key={`${idx}-${step.layer}`} className="liquid-glass provenance-item">
                  <div className="provenance-layer">
                    <span>{step.layer || "Pipeline Stage"}</span>
                    {step.models && <span className="provenance-models">{step.models}</span>}
                  </div>
                  {step.direction && (
                    <p style={{ margin: "4px 0 0", color: "var(--fg-soft)" }}>{step.direction}</p>
                  )}
                  {step.humanEdit && (
                    <p style={{ margin: "6px 0 0", color: "#ffffff" }}>
                      <strong>Human post:</strong> {step.humanEdit}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </SmoothCollapse>
      </div>

      {/* Right: Links & Share Dock */}
      <div className="liquid-glass glass-panel">
        <div className="panel-head-row">
          <h2 className="section-heading">Listen &amp; Watch</h2>
          {release.catalogNo.trim() && (
            <span className="tabular" style={{ fontSize: "0.78rem", color: "var(--fg-muted)" }}>
              {release.catalogNo.trim()}
            </span>
          )}
        </div>

        <div className="links-stack">
          {activeLinks.map(({ key, label }) => (
            <a
              key={key}
              href={release.links[key]}
              target="_blank"
              rel="noreferrer"
              className="liquid-glass link-row"
            >
              <span>{label}</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          ))}
          {activeLinks.length <= 1 && (
            <p style={{ margin: "4px 0 0", fontSize: "0.84rem", color: "var(--fg-soft)" }}>
              Streaming links for this studio drop can be attached anytime in Drop Builder.
            </p>
          )}
        </div>

        <div className="share-row">
          <button
            type="button"
            className="liquid-glass btn-glass-pill"
            onClick={() => {
              void buildSmartUrl().then((url) =>
                handleCopy(url, "Copied shareable release link.")
              );
            }}
          >
            <Link2 size={14} />
            <span>Copy Smart Link</span>
          </button>

          <div className="field-label-row">
            <InfoTip
              label="Embed Code"
              text="Copies an HTML iframe snippet so you can drop this interactive release player onto another website or blog."
            />
            <button
              type="button"
              className="liquid-glass btn-glass-pill"
              onClick={() => {
                void buildSmartUrl().then((url) =>
                  handleCopy(
                    buildEmbedSnippet(release, url),
                    "Copied responsive iframe embed code."
                  )
                );
              }}
            >
              <Code2 size={14} />
              <span>Copy Embed Code</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
