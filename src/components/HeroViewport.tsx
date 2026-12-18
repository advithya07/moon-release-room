import { Fragment, useEffect, useRef } from "react";
import { Film, MessageSquareText, Pause, Play, Plus, Share2 } from "lucide-react";
import type { StudioStemEngine } from "../audio/stemEngine";
import { DEFAULT_RELEASES } from "../data/releases";
import type { ReleaseItem, StudioMode } from "../types/release";
import { formatTimecode, getReleasePlaybackSource } from "../utils/shareState";
import { TopBar } from "./TopBar";

const DEFAULT_RELEASE_MAP = new Map(DEFAULT_RELEASES.map((r) => [r.id, r]));

interface HeroViewportProps {
  releases: ReleaseItem[];
  activeRelease: ReleaseItem;
  defaultIds?: Set<string>;
  openPanels: string[];
  openPinCount: number;
  isPlaying: boolean;
  currentTime: number;
  engineRef: React.MutableRefObject<StudioStemEngine | null>;
  onSelectRelease: (id: string) => void;
  onDeleteRelease: (id: string) => void;
  onClearEmptyDrafts?: () => void;
  onChangeMode: (mode: StudioMode) => void;
  onTogglePlay: () => void;
  onOpenCinema: () => void;
  onOpenReview: () => void;
  onShareRelease: () => void;
  onOpenBuilder: () => void;
  onOpenPressKit: () => void;
  onNavigateSection: (sectionId: string) => void;
  onReturnHome: () => void;
}

export function HeroViewport({
  releases,
  activeRelease,
  defaultIds,
  openPanels = [],
  openPinCount,
  isPlaying,
  currentTime,
  engineRef,
  onSelectRelease,
  onDeleteRelease,
  onClearEmptyDrafts,
  onChangeMode,
  onTogglePlay,
  onOpenCinema,
  onOpenReview,
  onShareRelease,
  onOpenBuilder,
  onOpenPressKit,
  onNavigateSection,
  onReturnHome,
}: HeroViewportProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const miniWaveRef = useRef<HTMLCanvasElement | null>(null);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

  const prevIdRef = useRef(activeRelease.id);
  const hasSwitchedRef = useRef(false);
  if (activeRelease.id !== prevIdRef.current) {
    prevIdRef.current = activeRelease.id;
    hasSwitchedRef.current = true;
  }
  const animateHeadline = hasSwitchedRef.current;

  const playbackSource = getReleasePlaybackSource(activeRelease);
  const videoUrl = activeRelease.videoUrl?.trim() || "";
  const coverUrl = activeRelease.coverUrl.trim();
  const defaultPreset = DEFAULT_RELEASE_MAP.get(activeRelease.id);
  const hasCustomCover =
    Boolean(coverUrl) &&
    (!defaultPreset || coverUrl !== defaultPreset.coverUrl || Boolean(activeRelease.youtubeUrl));
  const useAmbientDefaultVideo =
    !videoUrl && !hasCustomCover && playbackSource !== "none";
  const heroBgVideoSrc = videoUrl || (useAmbientDefaultVideo ? "/ambient-loop.mp4" : "");
  const heroRate = videoUrl ? 1 : 0.5;

  // Maintain calm 0.5x ambient playback rate on default loop, 1x on project film
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = heroRate;
    const onPlay = () => {
      vid.playbackRate = heroRate;
    };
    vid.addEventListener("play", onPlay);
    return () => vid.removeEventListener("play", onPlay);
  }, [heroBgVideoSrc, heroRate]);

  const drawMiniWave = () => {
    const canvas = miniWaveRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const barCount = 18;
    const bars =
      engineRef.current?.getFrequencyBars(barCount, isPlaying) ?? new Array(barCount).fill(0.18);
    const gap = 2;
    const barW = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const progressRatio =
      activeRelease.audio.durationSec > 0
        ? currentTimeRef.current / activeRelease.audio.durationSec
        : 0;

    bars.forEach((amp, idx) => {
      const x = idx * (barW + gap);
      const h = Math.max(3, amp * (height - 2));
      const y = (height - h) / 2;
      const passed = idx / barCount <= progressRatio;
      ctx.fillStyle = passed ? "rgba(255, 255, 255, 0.96)" : "rgba(255, 255, 255, 0.36)";
      ctx.beginPath();
      ctx.roundRect(x, y, barW, h, 999);
      ctx.fill();
    });
  };

  // Continuous 60fps loop only while playing
  useEffect(() => {
    if (!isPlaying) {
      drawMiniWave();
      return;
    }
    let rafId = 0;
    const loop = () => {
      drawMiniWave();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeRelease.id, activeRelease.audio.durationSec]);

  // Redraw when seeking while paused
  useEffect(() => {
    if (!isPlaying) {
      drawMiniWave();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTime, isPlaying]);

  const renderHeadline = () => {
    if (!activeRelease.title.trim()) {
      return <span style={{ opacity: 0.42 }}>Unnamed</span>;
    }
    const word = activeRelease.italicWord?.trim();
    const totalLen = Math.max(1, [...activeRelease.title].length);

    const renderWords = (text: string, offset: number) => {
      const tokens = text.split(/( +)/);
      let cursor = offset;
      return tokens.map((token, tokenIdx) => {
        if (!token) return null;
        if (/^ +$/.test(token)) {
          cursor += token.length;
          return <Fragment key={`sp-${offset}-${tokenIdx}`}>{token}</Fragment>;
        }
        const wordStart = cursor;
        cursor += [...token].length;
        return (
          <span key={`w-${wordStart}`} className="headline-word">
            {[...token].map((char, charIdx) => (
              <span
                key={wordStart + charIdx}
                className={animateHeadline ? "headline-char" : undefined}
                style={
                  animateHeadline
                    ? { animationDelay: `${((wordStart + charIdx) / totalLen) * 540}ms` }
                    : undefined
                }
              >
                {char}
              </span>
            ))}
          </span>
        );
      });
    };

    if (!word || !activeRelease.title.includes(word)) {
      return renderWords(activeRelease.title, 0);
    }
    const idx = activeRelease.title.indexOf(word);
    const before = activeRelease.title.slice(0, idx);
    const after = activeRelease.title.slice(idx + word.length);
    return (
      <>
        {renderWords(before, 0)}
        <em>{renderWords(word, idx)}</em>
        {renderWords(after, idx + word.length)}
      </>
    );
  };

  const cinemaOpen = openPanels.includes("cinema");
  const reviewOpen = openPanels.includes("review");
  const titleCharCount = [...activeRelease.title.trim()].length;
  const headlineSizeClass =
    titleCharCount > 36
      ? "hero-headline--xlong"
      : titleCharCount > 24
        ? "hero-headline--long"
        : "";

  return (
    <section className="hero-viewport" aria-label="Release Premiere Hero">
      {heroBgVideoSrc ? (
        <video
          key={heroBgVideoSrc}
          ref={videoRef}
          src={heroBgVideoSrc}
          className={`hero-bg-video ${videoUrl ? "hero-bg-video--project" : ""}`}
          muted
          autoPlay
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        />
      ) : hasCustomCover ? (
        <img
          key={coverUrl}
          src={coverUrl}
          alt=""
          className="hero-bg-cover"
          aria-hidden="true"
        />
      ) : null}
      {(Boolean(videoUrl) || hasCustomCover) && (
        <div className="hero-bg-vignette" aria-hidden="true" />
      )}
      <div className="hero-bottom-feather" aria-hidden="true" />

      <TopBar
        releases={releases}
        activeReleaseId={activeRelease.id}
        defaultIds={defaultIds}
        openPanels={openPanels}
        onSelectRelease={onSelectRelease}
        onDeleteRelease={onDeleteRelease}
        onClearEmptyDrafts={onClearEmptyDrafts}
        onChangeMode={onChangeMode}
        onNavigateSection={onNavigateSection}
        onReturnHome={onReturnHome}
        onOpenBuilder={onOpenBuilder}
        onOpenPressKit={onOpenPressKit}
      />

      <div className="hero-center">
        <h1
          key={activeRelease.id}
          className={`hero-headline ${headlineSizeClass}`.trim()}
          aria-label={activeRelease.title.trim() || "Unnamed"}
        >
          {renderHeadline()}
        </h1>

        {(() => {
          const metaParts = [
            activeRelease.catalogNo.trim(),
            activeRelease.runtimeLabel.trim(),
            activeRelease.audio.bpm > 0 ? `${activeRelease.audio.bpm} BPM` : "",
          ].filter(Boolean);
          const hasSub = Boolean(activeRelease.subtitle.trim()) || metaParts.length > 0;
          if (!hasSub) {
            return (
              <p className="hero-subline" style={{ opacity: 0.56 }}>
                Empty studio draft — fill in details or paste a YouTube link in Drop Builder
              </p>
            );
          }
          return (
            <p className="hero-subline">
              {activeRelease.subtitle.trim()}
              {activeRelease.subtitle.trim() && metaParts.length > 0 ? " " : ""}
              {metaParts.length > 0 && (
                <span style={{ whiteSpace: "nowrap" }}>({metaParts.join(", ")})</span>
              )}
            </p>
          );
        })()}

        {(() => {
          const capsuleTitle =
            playbackSource === "video"
              ? activeRelease.kind || "Short Film"
              : playbackSource === "youtube"
                ? "YouTube Screening"
                : playbackSource === "audio"
                  ? "Audio Track"
                  : playbackSource === "none"
                    ? "No Media Attached"
                    : activeRelease.kind;
          const capsuleSub =
            playbackSource === "none"
              ? "Add short film, YouTube, or audio in Drop Builder"
              : playbackSource === "video"
                ? `${formatTimecode(currentTime)} / ${formatTimecode(activeRelease.audio.durationSec)}${
                    activeRelease.aspectLabel.trim()
                      ? ` · ${activeRelease.aspectLabel.trim()}`
                      : ""
                  }`
                : playbackSource === "youtube"
                  ? `${formatTimecode(currentTime)} / ${formatTimecode(activeRelease.audio.durationSec)}`
                  : `${formatTimecode(currentTime)} / ${formatTimecode(activeRelease.audio.durationSec)}${
                      activeRelease.audio.musicalKey.trim()
                        ? ` · ${activeRelease.audio.musicalKey.trim()}`
                        : ""
                    }`;
          const ctaLabel =
            playbackSource === "none"
              ? "Add Media"
              : playbackSource === "video"
                ? isPlaying
                  ? "Pause Film"
                  : "Play Film"
                : playbackSource === "youtube"
                  ? isPlaying
                    ? "Pause Video"
                    : "Play Video"
                  : playbackSource === "audio"
                    ? isPlaying
                      ? "Pause Audio"
                      : "Play Audio"
                    : isPlaying
                      ? "Pause Stems"
                      : "Play Stems";

          return (
            <div className="hero-capsule-wrap">
              <div className="liquid-glass hero-capsule">
                <div className="hero-capsule-meta">
                  <canvas ref={miniWaveRef} className="hero-mini-wave" aria-hidden="true" />
                  <div className="hero-capsule-text">
                    <span className="hero-capsule-title">{capsuleTitle}</span>
                    <span className="hero-capsule-sub">{capsuleSub}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-white-pill hero-play-cta"
                  onClick={onTogglePlay}
                >
                  {playbackSource === "none" ? (
                    <Plus size={15} />
                  ) : isPlaying ? (
                    <Pause size={15} />
                  ) : (
                    <Play size={15} />
                  )}
                  <span>{ctaLabel}</span>
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      <div className="hero-circle-row" aria-label="Quick studio actions">
        <button
          type="button"
          className={`liquid-glass-circle circle-action-btn ${cinemaOpen ? "is-active" : ""}`}
          onClick={onOpenCinema}
          aria-pressed={cinemaOpen}
          aria-label="Toggle Cinema Screen"
          title="Cinema Screen"
        >
          <Film size={20} />
        </button>

        <button
          type="button"
          className={`liquid-glass-circle circle-action-btn ${reviewOpen ? "is-active" : ""}`}
          onClick={onOpenReview}
          aria-pressed={reviewOpen}
          aria-label={
            openPinCount > 0 ? `Toggle Team Review (${openPinCount} open)` : "Toggle Team Review"
          }
          title="Team Review (R)"
        >
          <MessageSquareText size={20} />
          {openPinCount > 0 && (
            <span className="circle-action-badge" aria-hidden="true">
              {openPinCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="liquid-glass-circle circle-action-btn"
          onClick={onShareRelease}
          aria-label="Copy shareable release link"
          title="Copy Smart Link"
        >
          <Share2 size={20} />
        </button>
      </div>
    </section>
  );
}
