import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { usePresence } from "../hooks/usePresence";
import type { ReleaseItem } from "../types/release";
import {
  downloadPressKitZip,
  renderPressCards,
  type GeneratedPressCards,
} from "../utils/pressKit";

interface PressKitModalProps {
  open: boolean;
  release: ReleaseItem;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function PressKitModal({ open, release, onClose, onNotify }: PressKitModalProps) {
  const { mounted, state, onTransitionEnd, onAnimationEnd } = usePresence(open, 280);
  const [cards, setCards] = useState<GeneratedPressCards | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setCards(null);
    renderPressCards(release).then((res) => {
      if (active) setCards(res);
    });
    return () => {
      active = false;
    };
  }, [open, release]);

  const handleDownload = async () => {
    if (!cards) return;
    setDownloading(true);
    try {
      await downloadPressKitZip(release, cards, window.location.href);
      onNotify(`Downloaded Press Kit zip for ${release.title}.`);
      onClose();
    } finally {
      setDownloading(false);
    }
  };

  if (!mounted) return null;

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
      <div className="liquid-glass-overlay modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2 className="section-heading" style={{ fontSize: "1.15rem" }}>
              1-Click Press &amp; Creator Kit
            </h2>
            <span style={{ fontSize: "0.84rem", color: "var(--fg-soft)" }}>
              Auto-rendered 16:9 YouTube card, 9:16 social story, square cover, press sheet, and JSON
              config.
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

        <div className="drawer-body">
          <div className="press-preview-grid">
            <div>
              <div className="tabular" style={{ fontSize: "0.75rem", marginBottom: 8, color: "var(--fg-soft)" }}>
                youtube-thumbnail-16x9.png (1280×720)
              </div>
              <div className="press-img-box press-img-box--16x9">
                {cards ? (
                  <img
                    src={cards.youtubeDataUrl}
                    alt="Generated 16:9 YouTube card"
                    className="fade-in-content"
                  />
                ) : (
                  <div className="press-placeholder">Rendering 16:9 card...</div>
                )}
              </div>
            </div>
            <div>
              <div className="tabular" style={{ fontSize: "0.75rem", marginBottom: 8, color: "var(--fg-soft)" }}>
                social-story-9x16.png (1080×1920)
              </div>
              <div className="press-img-box press-img-box--9x16">
                {cards ? (
                  <img
                    src={cards.storyDataUrl}
                    alt="Generated 9:16 vertical story card"
                    className="fade-in-content"
                  />
                ) : (
                  <div className="press-placeholder">Rendering 9:16 story...</div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="drawer-footer">
          <button type="button" className="liquid-glass btn-glass-pill" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn-white-pill"
            disabled={!cards || downloading}
            onClick={() => void handleDownload()}
          >
            <Download size={14} />
            <span>{downloading ? "Packaging ZIP..." : "Download Press Kit (.zip)"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
