import { useEffect, useState } from "react";
import { Check, Copy, Download, FileCode2, FileText, Image as ImageIcon, X } from "lucide-react";
import { usePresence } from "../hooks/usePresence";
import type { ReleaseItem } from "../types/release";
import {
  downloadDataUrl,
  downloadPressKitZip,
  getDefaultPressKitOptions,
  renderPressCards,
  type GeneratedPressCards,
  type PressCardStamp,
  type PressKitOptions,
} from "../utils/pressKit";
import { copyToClipboard } from "../utils/shareState";
import { InfoTip } from "./InfoTip";

interface PressKitModalProps {
  open: boolean;
  release: ReleaseItem;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type AssetTab = "youtube" | "story" | "square" | "press" | "embed" | "json";

function getStampsForRelease(release: ReleaseItem): PressCardStamp[] {
  if (release.kind === "Short Film + OST") {
    return ["PREMIERE", "DIRECTOR'S CUT", "FESTIVAL", "OST"];
  }
  if (release.kind === "Episodic Teaser") {
    return ["PREMIERE", "DIRECTOR'S CUT", "FESTIVAL", "OUT NOW"];
  }
  return ["OUT NOW", "PREMIERE", "STUDIO CUT", "OST"];
}

function getAssetItems(release: ReleaseItem): Array<{
  id: AssetTab;
  label: string;
  filename: string;
  meta: string;
  kind: "image" | "text";
}> {
  const isFilm = release.kind !== "Music Single";
  return [
    {
      id: "youtube",
      label: isFilm ? "16:9 Title Card" : "16:9 YouTube",
      filename: "youtube-thumbnail-16x9.png",
      meta: "1280 × 720 PNG",
      kind: "image",
    },
    {
      id: "story",
      label: isFilm ? "9:16 Poster" : "9:16 Story",
      filename: "social-story-9x16.png",
      meta: "1080 × 1920 PNG",
      kind: "image",
    },
    {
      id: "square",
      label: isFilm ? "1:1 Key Art" : "1:1 Cover",
      filename: "cover-square-1080.png",
      meta: "1080 × 1080 PNG",
      kind: "image",
    },
    {
      id: "press",
      label: isFilm ? "EPK Sheet" : "Press Sheet",
      filename: "press-sheet.txt",
      meta: isFilm ? "Specs, cues & credits" : "Credits & links",
      kind: "text",
    },
    {
      id: "embed",
      label: "Embed Card",
      filename: "embed-card.html",
      meta: "HTML snippet",
      kind: "text",
    },
    {
      id: "json",
      label: "JSON Config",
      filename: "release-config.json",
      meta: "Release schema",
      kind: "text",
    },
  ];
}

export function PressKitModal({ open, release, onClose, onNotify }: PressKitModalProps) {
  const { mounted, state, onTransitionEnd, onAnimationEnd } = usePresence(open, 280);
  const [cards, setCards] = useState<GeneratedPressCards | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [activeTab, setActiveTab] = useState<AssetTab>("youtube");
  const [options, setOptions] = useState<PressKitOptions>(() =>
    getDefaultPressKitOptions(release)
  );
  const [copiedKey, setCopiedKey] = useState<AssetTab | null>(null);

  useEffect(() => {
    setOptions(getDefaultPressKitOptions(release));
  }, [release.id, release.kind, release.aspectLabel]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const pageUrl = window.location.href;
    renderPressCards(release, options, pageUrl).then((res) => {
      if (active) setCards(res);
    });
    return () => {
      active = false;
    };
  }, [open, release, options]);

  useEffect(() => {
    if (!open) {
      setCards(null);
      setCopiedKey(null);
      setActiveTab("youtube");
    }
  }, [open]);

  const handleDownloadZip = async () => {
    if (!cards) return;
    setDownloading(true);
    try {
      await downloadPressKitZip(release, cards, window.location.href);
      onNotify(`Downloaded Press Kit zip for ${release.title.trim() || "Untitled Drop"}.`);
      onClose();
    } finally {
      setDownloading(false);
    }
  };

  const isFilm = release.kind !== "Music Single";
  const stamps = getStampsForRelease(release);
  const assetItems = getAssetItems(release);
  const activeItem = assetItems.find((item) => item.id === activeTab) ?? assetItems[0];

  const getActiveImageUrl = (): string | null => {
    if (!cards) return null;
    if (activeTab === "youtube") return cards.youtubeDataUrl;
    if (activeTab === "story") return cards.storyDataUrl;
    if (activeTab === "square") return cards.squareDataUrl;
    return null;
  };

  const getActiveText = (): string => {
    if (!cards) return "";
    if (activeTab === "press") return cards.pressSheetText;
    if (activeTab === "embed") return cards.embedHtml;
    if (activeTab === "json") return cards.configJson;
    return "";
  };

  const handleSingleAction = async () => {
    if (!cards) return;
    const imgUrl = getActiveImageUrl();
    if (imgUrl) {
      downloadDataUrl(imgUrl, activeItem.filename);
      onNotify(`Saved ${activeItem.filename}.`);
      return;
    }
    const text = getActiveText();
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(activeTab);
      window.setTimeout(() => setCopiedKey((prev) => (prev === activeTab ? null : prev)), 1800);
      onNotify(`Copied ${activeItem.filename} to clipboard.`);
    } else {
      onNotify("Clipboard unavailable; use the full .zip download.");
    }
  };

  if (!mounted) return null;

  const activeImageUrl = getActiveImageUrl();

  return (
    <div
      className="modal-center-wrap"
      data-state={state}
      role="dialog"
      aria-modal="true"
      aria-label="Press Kit Generator"
      onTransitionEnd={onTransitionEnd}
      onAnimationEnd={onAnimationEnd}
      onClick={onClose}
    >
      <div
        className="liquid-glass-overlay modal-card press-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div style={{ minWidth: 0 }}>
            <h2 className="section-heading" style={{ fontSize: "1.15rem" }}>
              Press &amp; Creator Kit
            </h2>
            <span className="tabular" style={{ fontSize: "0.82rem", color: "var(--fg-soft)" }}>
              {[
                release.catalogNo.trim(),
                release.title.trim() || "Untitled Drop",
                isFilm
                  ? "Ready for YouTube, Reels, Festivals & Press"
                  : "Ready for YouTube, Stories, DSPs & Press",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          <button
            type="button"
            className="liquid-glass-circle icon-circle-sm"
            onClick={onClose}
            aria-label="Close press kit modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body press-modal-body">
          <div className="press-workbench">
            {/* Left Stage: Live Preview */}
            <div className="press-stage-col">
              <div className="press-asset-tabs" role="tablist" aria-label="Press kit assets">
                {assetItems.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === item.id}
                    className={`press-asset-tab ${activeTab === item.id ? "is-active" : ""}`}
                    onClick={() => setActiveTab(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="press-stage-surface">
                {!cards ? (
                  <div className="press-placeholder">Rendering studio kit...</div>
                ) : activeImageUrl ? (
                  <div className={`press-stage-frame press-stage-frame--${activeTab}`}>
                    <img
                      src={activeImageUrl}
                      alt={`${release.title} ${activeItem.label}`}
                      className="press-stage-img"
                    />
                  </div>
                ) : (
                  <pre className="press-code-preview">{getActiveText()}</pre>
                )}
              </div>

              <div className="press-stage-bar">
                <div className="press-stage-meta tabular">
                  <span style={{ color: "#ffffff", fontWeight: 500 }}>{activeItem.filename}</span>
                  <span style={{ color: "var(--fg-muted)" }}>· {activeItem.meta}</span>
                </div>
                <button
                  type="button"
                  className="liquid-glass btn-glass-pill press-single-btn"
                  disabled={!cards}
                  onClick={() => void handleSingleAction()}
                >
                  {activeItem.kind === "image" ? (
                    <>
                      <Download size={13} />
                      <span>Save PNG</span>
                    </>
                  ) : copiedKey === activeTab ? (
                    <>
                      <Check size={13} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right Rail: Art Direction & Zip Manifest */}
            <aside className="press-controls-col" aria-label="Kit styling and contents">
              <div className="press-control-section">
                <div className="field-label-row">
                  <InfoTip
                    label="Art Direction"
                    text="Cinema Bleed fills the full card with your artwork; Archival Plate frames a square cover over a soft blurred wash."
                  />
                  <span className="field-label">Art Direction</span>
                </div>
                <div className="liquid-glass segmented-strip press-layout-strip">
                  <button
                    type="button"
                    className={`seg-btn ${options.layout === "bleed" ? "is-active" : ""}`}
                    aria-pressed={options.layout === "bleed"}
                    onClick={() => setOptions((prev) => ({ ...prev, layout: "bleed" }))}
                  >
                    Cinema Bleed
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${options.layout === "plate" ? "is-active" : ""}`}
                    aria-pressed={options.layout === "plate"}
                    onClick={() => setOptions((prev) => ({ ...prev, layout: "plate" }))}
                  >
                    Archival Plate
                  </button>
                </div>
              </div>

              <div className="press-control-section">
                <div className="field-label-row">
                  <InfoTip
                    label="Release Stamp"
                    text="A short status badge printed in the top-right corner of exported artwork cards (like PREMIERE, DIRECTOR'S CUT, or OUT NOW)."
                  />
                  <span className="field-label">Release Stamp</span>
                </div>
                <div className="press-stamp-grid">
                  {stamps.map((stamp) => (
                    <button
                      key={stamp}
                      type="button"
                      className={`press-stamp-chip ${options.stamp === stamp ? "is-active" : ""}`}
                      aria-pressed={options.stamp === stamp}
                      onClick={() => setOptions((prev) => ({ ...prev, stamp }))}
                    >
                      {stamp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="press-control-section">
                {options.layout === "bleed" && (
                  <div className="press-toggle-row">
                    <div className="field-label-row">
                      <InfoTip
                        label="Widescreen Matte"
                        text="Adds theatrical black letterbox bars so wide 2.39:1 shots fit cleanly without cropping the sides."
                      />
                      <span className="field-label">Widescreen Matte</span>
                    </div>
                    <button
                      type="button"
                      className={`press-stamp-chip ${options.cinemaMatte ? "is-active" : ""}`}
                      aria-pressed={options.cinemaMatte}
                      onClick={() =>
                        setOptions((prev) => ({ ...prev, cinemaMatte: !prev.cinemaMatte }))
                      }
                    >
                      {options.cinemaMatte ? "2.39:1" : "Off"}
                    </button>
                  </div>
                )}

                <div className="press-toggle-row">
                  <div className="field-label-row">
                    <InfoTip
                      label="Hairline Border"
                      text="Draws a subtle studio frame line around the inside edge of exported PNG artwork cards."
                    />
                    <span className="field-label">Hairline Border</span>
                  </div>
                  <button
                    type="button"
                    className={`press-stamp-chip ${options.showFrame ? "is-active" : ""}`}
                    aria-pressed={options.showFrame}
                    onClick={() => setOptions((prev) => ({ ...prev, showFrame: !prev.showFrame }))}
                  >
                    {options.showFrame ? "On" : "Off"}
                  </button>
                </div>
              </div>

              <div className="press-control-section press-manifest-section">
                <div className="press-toggle-row">
                  <div className="field-label-row">
                    <InfoTip
                      label="Bundle Manifest"
                      text="All 6 studio files included in the Press Kit .zip download: PNG artwork cards, EPK text sheet, HTML embed snippet, and JSON config."
                    />
                    <span className="field-label">Bundle Manifest</span>
                  </div>
                  <span className="tabular" style={{ fontSize: "0.74rem", color: "var(--fg-muted)" }}>
                    6 files
                  </span>
                </div>
                <div className="press-manifest-list">
                  {assetItems.map((item) => {
                    const isSelected = activeTab === item.id;
                    const Icon =
                      item.kind === "image"
                        ? ImageIcon
                        : item.id === "press"
                          ? FileText
                          : FileCode2;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`press-manifest-row ${isSelected ? "is-active" : ""}`}
                        onClick={() => setActiveTab(item.id)}
                      >
                        <Icon size={13} aria-hidden="true" />
                        <span className="press-manifest-name">{item.filename}</span>
                        <span className="press-manifest-meta tabular">{item.meta}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>
        </div>

        <div className="drawer-footer press-modal-footer">
          <span className="tabular press-footer-status">
            Client-rendered at full resolution · 0 external servers
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="liquid-glass btn-glass-pill" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="btn-white-pill"
              disabled={!cards || downloading}
              onClick={() => void handleDownloadZip()}
            >
              <Download size={14} />
              <span>{downloading ? "Packaging ZIP..." : "Download Full Kit (.zip)"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
