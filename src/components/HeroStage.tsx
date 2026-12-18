import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Film,
  Headphones,
  Pause,
  Pin,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ReleaseItem, ReviewCategory, ReviewPin, StudioMode } from "../types/release";
import type { StemMixState, StudioStemEngine } from "../audio/stemEngine";
import {
  extractYouTubeId,
  formatTimecode,
  type ReleasePlaybackSource,
} from "../utils/shareState";
import { SmoothCollapse } from "./SmoothCollapse";
import { InfoTip } from "./InfoTip";

interface HeroStageProps {
  release: ReleaseItem;
  mode: StudioMode;
  stageView: "audio" | "video";
  onStageViewChange: (view: "audio" | "video") => void;
  forceStoryboard: boolean;
  onToggleStoryboard: () => void;
  playbackSource: ReleasePlaybackSource;
  isPlaying: boolean;
  currentTime: number;
  seekSignal: { seq: number; sec: number };
  stemMix: StemMixState;
  pins: ReviewPin[];
  engineRef: React.MutableRefObject<StudioStemEngine | null>;
  inlinePinOpen: boolean;
  draftTimestamp: number;
  onCloseInlinePin: () => void;
  onOpenInlinePinAt: (timeSec: number) => void;
  onAddPin: (pin: Omit<ReviewPin, "id" | "createdAt">) => void;
  onTogglePinStatus: (id: string) => void;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onVideoTime: (timeSec: number) => void;
  onVideoState: (playing: boolean, ended?: boolean) => void;
  onVideoDuration: (durationSec: number) => void;
  onVideoError: () => void;
  onYouTubeTime: (timeSec: number) => void;
  onYouTubeState: (playing: boolean, ended?: boolean) => void;
  onYouTubeDuration: (durationSec: number) => void;
  onToggleStem: (stemId: "chords" | "melody" | "texture") => void;
  onSoloStem: (stemId: "chords" | "melody" | "texture") => void;
  onStemVolume: (stemId: "chords" | "melody" | "texture", volume: number) => void;
}

const CATEGORIES: ReviewCategory[] = ["Visuals", "Audio Mix", "Pacing", "AI Artifact", "Copy"];

export function HeroStage({
  release,
  mode,
  stageView,
  onStageViewChange,
  forceStoryboard,
  onToggleStoryboard,
  playbackSource,
  isPlaying,
  currentTime,
  seekSignal,
  stemMix,
  pins,
  engineRef,
  inlinePinOpen,
  draftTimestamp,
  onCloseInlinePin,
  onOpenInlinePinAt,
  onAddPin,
  onTogglePinStatus,
  onTogglePlay,
  onSeek,
  onVideoTime,
  onVideoState,
  onVideoDuration,
  onVideoError,
  onYouTubeTime,
  onYouTubeState,
  onYouTubeDuration,
  onToggleStem,
  onSoloStem,
  onStemVolume,
}: HeroStageProps) {
  const youtubeId = extractYouTubeId(release.youtubeUrl);
  const videoUrl = release.videoUrl?.trim() || "";
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [pinCategory, setPinCategory] = useState<ReviewCategory>("Visuals");
  const [pinAuthor, setPinAuthor] = useState(() => {
    try {
      return localStorage.getItem("tmd_reviewer_name_v1") || "Studio";
    } catch {
      return "Studio";
    }
  });
  const [pinNote, setPinNote] = useState("");

  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cinemaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const youtubeIframeRef = useRef<HTMLIFrameElement | null>(null);
  const cinemaImgRef = useRef<HTMLImageElement | null>(null);
  const [cinemaImgVersion, setCinemaImgVersion] = useState(0);
  const [cinemaMountVersion, setCinemaMountVersion] = useState(0);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const draggingScrubberRef = useRef(false);

  const ytReadyRef = useRef(false);
  const lastYtStateRef = useRef<boolean | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const ytListenTimerRef = useRef<number | null>(null);

  const localVideoActive = stageView === "video" && Boolean(videoUrl) && !forceStoryboard;
  const youtubeActive = stageView === "video" && !videoUrl && Boolean(youtubeId) && !forceStoryboard;

  const sendYouTubeCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = youtubeIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  }, []);

  const startYouTubeListening = useCallback(() => {
    const win = youtubeIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
    if (ytListenTimerRef.current !== null) {
      window.clearTimeout(ytListenTimerRef.current);
    }
    ytListenTimerRef.current = window.setTimeout(() => {
      if (!ytReadyRef.current) {
        youtubeIframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
          "*"
        );
      }
    }, 260);
  }, []);

  useEffect(() => {
    ytReadyRef.current = false;
    lastYtStateRef.current = null;
    pendingSeekRef.current = null;
    return () => {
      if (ytListenTimerRef.current !== null) {
        window.clearTimeout(ytListenTimerRef.current);
        ytListenTimerRef.current = null;
      }
    };
  }, [youtubeId, youtubeActive]);

  useEffect(() => {
    if (!youtubeActive) return;

    const onMessage = (e: MessageEvent) => {
      const iframeWin = youtubeIframeRef.current?.contentWindow;
      if (iframeWin && e.source !== iframeWin) return;
      if (
        !iframeWin &&
        e.origin !== "https://www.youtube.com" &&
        e.origin !== "https://www.youtube-nocookie.com"
      ) {
        return;
      }
      if (typeof e.data !== "string" || !e.data.startsWith("{")) return;

      let parsed: { event?: string; info?: unknown };
      try {
        parsed = JSON.parse(e.data) as { event?: string; info?: unknown };
      } catch {
        return;
      }

      if (parsed.event === "onReady" || (parsed.event === "infoDelivery" && !ytReadyRef.current)) {
        const firstReady = !ytReadyRef.current;
        ytReadyRef.current = true;
        if (firstReady) {
          sendYouTubeCommand(release.audio.audioUrl ? "mute" : "unMute");
          const seekTarget = pendingSeekRef.current ?? (currentTimeRef.current > 0.4 ? currentTimeRef.current : null);
          pendingSeekRef.current = null;
          if (seekTarget !== null) {
            sendYouTubeCommand("seekTo", [Math.max(0, seekTarget), true]);
          }
          if (isPlayingRef.current) {
            lastYtStateRef.current = true;
            sendYouTubeCommand("playVideo");
          }
        }
      }

      const infoObj =
        typeof parsed.info === "object" && parsed.info !== null
          ? (parsed.info as { currentTime?: unknown; duration?: unknown; playerState?: unknown })
          : null;

      if (infoObj && typeof infoObj.duration === "number" && infoObj.duration > 0) {
        onYouTubeDuration(Math.round(infoObj.duration));
      }

      if (
        infoObj &&
        typeof infoObj.currentTime === "number" &&
        Number.isFinite(infoObj.currentTime) &&
        !draggingScrubberRef.current
      ) {
        onYouTubeTime(infoObj.currentTime);
      }

      const playerState =
        parsed.event === "onStateChange" && typeof parsed.info === "number"
          ? parsed.info
          : typeof infoObj?.playerState === "number"
            ? infoObj.playerState
            : null;

      if (playerState === 1) {
        lastYtStateRef.current = true;
        onYouTubeState(true);
      } else if (playerState === 2) {
        lastYtStateRef.current = false;
        onYouTubeState(false);
      } else if (playerState === 0) {
        lastYtStateRef.current = false;
        onYouTubeState(false, true);
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [
    youtubeActive,
    release.audio.audioUrl,
    sendYouTubeCommand,
    onYouTubeTime,
    onYouTubeState,
    onYouTubeDuration,
  ]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    // Let YouTube embed provide the soundtrack when active and no custom audio track is attached
    const yieldAudioToYouTube = youtubeActive && !release.audio.audioUrl;
    engine.setMuted(yieldAudioToYouTube);
    return () => {
      engine.setMuted(false);
    };
  }, [youtubeActive, release.audio.audioUrl, engineRef]);

  useEffect(() => {
    if (!youtubeActive) return;
    if (lastYtStateRef.current === isPlaying) return;
    lastYtStateRef.current = isPlaying;
    sendYouTubeCommand(release.audio.audioUrl ? "mute" : "unMute");
    sendYouTubeCommand(isPlaying ? "playVideo" : "pauseVideo");
  }, [youtubeActive, isPlaying, release.audio.audioUrl, sendYouTubeCommand]);

  const lastSeekSeqRef = useRef(seekSignal.seq);
  useEffect(() => {
    if (seekSignal.seq === lastSeekSeqRef.current) return;
    lastSeekSeqRef.current = seekSignal.seq;
    if (localVideoActive && stageVideoRef.current) {
      stageVideoRef.current.currentTime = Math.max(0, seekSignal.sec);
      return;
    }
    if (!youtubeActive) return;
    if (!ytReadyRef.current) {
      pendingSeekRef.current = seekSignal.sec;
    }
    sendYouTubeCommand("seekTo", [Math.max(0, seekSignal.sec), true]);
  }, [seekSignal, localVideoActive, youtubeActive, sendYouTubeCommand]);

  // Keep local short film <video> synced with play/pause and external audio mute state
  useEffect(() => {
    const vid = stageVideoRef.current;
    if (!localVideoActive || !vid) return;
    vid.muted = Boolean(release.audio.audioUrl?.trim());
    if (Math.abs(vid.currentTime - currentTimeRef.current) > 0.6) {
      try {
        vid.currentTime = Math.max(0, currentTimeRef.current);
      } catch {
        // Ignore seek before metadata loads
      }
    }
    if (isPlaying) {
      if (vid.paused) {
        void vid.play().catch(() => {
          onVideoState(false);
        });
      }
    } else if (!vid.paused) {
      vid.pause();
    }
  }, [localVideoActive, isPlaying, release.audio.audioUrl, onVideoState]);

  const handleStageSeek = useCallback(
    (sec: number) => {
      onSeek(sec);
    },
    [onSeek]
  );

  const setCinemaCanvasRef = useCallback((node: HTMLCanvasElement | null) => {
    if (cinemaCanvasRef.current !== node) {
      cinemaCanvasRef.current = node;
      if (node) setCinemaMountVersion((v) => v + 1);
    }
  }, []);

  useEffect(() => {
    setSelectedPinId(null);
  }, [release.id]);

  useEffect(() => {
    if (mode !== "review") {
      setSelectedPinId(null);
    }
  }, [mode]);

  useEffect(() => {
    const src = release.coverUrl.trim();
    if (!src) {
      cinemaImgRef.current = null;
      setCinemaImgVersion((v) => v + 1);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cinemaImgRef.current = img;
      setCinemaImgVersion((v) => v + 1);
    };
    img.onerror = () => {
      cinemaImgRef.current = null;
      setCinemaImgVersion((v) => v + 1);
    };
    img.src = src;
  }, [release.coverUrl]);

  const activeCueIndex = useMemo(() => {
    if (release.cues.length === 0) return 0;
    for (let i = release.cues.length - 1; i >= 0; i--) {
      if (currentTime >= release.cues[i].timeSec) return i;
    }
    return 0;
  }, [release.cues, currentTime]);

  const activeCue = release.cues[activeCueIndex] ?? null;

  // Monochrome Web Audio analyser bars (continuous 60fps loop only while playing)
  const drawWave = () => {
    const canvas = waveCanvasRef.current;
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

    const barCount = 44;
    const bars =
      engineRef.current?.getFrequencyBars(barCount, isPlaying) ?? new Array(barCount).fill(0.14);
    const gap = 3;
    const barW = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const progressRatio =
      release.audio.durationSec > 0 ? currentTimeRef.current / release.audio.durationSec : 0;

    bars.forEach((amp, idx) => {
      const x = idx * (barW + gap);
      const h = Math.max(4, amp * (height - 6));
      const y = (height - h) / 2;
      const passed = idx / barCount <= progressRatio;
      ctx.fillStyle = passed ? "rgba(255, 255, 255, 0.96)" : "rgba(255, 255, 255, 0.24)";
      ctx.beginPath();
      ctx.roundRect(x, y, barW, h, 999);
      ctx.fill();
    });
  };

  useEffect(() => {
    if (!isPlaying) {
      drawWave();
      return;
    }
    let rafId = 0;
    const loop = () => {
      drawWave();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, release.id, release.audio.durationSec]);

  useEffect(() => {
    if (!isPlaying) {
      drawWave();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTime, isPlaying]);

  // 24fps Cinema Screen storyboard canvas synced to playback
  const drawCinemaFrame = () => {
    const canvas = cinemaCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 960;
    const h = 540;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.fillStyle = "#080808";
    ctx.fillRect(0, 0, w, h);

    const img = cinemaImgRef.current;
    const tNow = currentTimeRef.current;
    const progress = release.audio.durationSec > 0 ? tNow / release.audio.durationSec : 0;
    const bars = engineRef.current?.getFrequencyBars(8) ?? [];
    const energy = bars.length > 0 ? bars.reduce((a, b) => a + b, 0) / bars.length : 0.14;

    if (img && img.complete && img.naturalWidth > 0) {
      const sceneZoom = 1.04 + (activeCueIndex % 3) * 0.06 + progress * 0.06;
      const panDir = activeCueIndex % 2 === 0 ? 1 : -1;
      const panX = panDir * (progress - 0.5) * 48;
      const panY = Math.sin(progress * Math.PI * 2 + activeCueIndex) * 14;

      const ir = img.width / img.height;
      const dr = w / h;
      let dw = w * sceneZoom;
      let dh = h * sceneZoom;
      if (ir > dr) {
        dw = dh * ir;
      } else {
        dh = dw / ir;
      }
      const dx = (w - dw) / 2 + panX;
      const dy = (h - dh) / 2 + panY;

      ctx.save();
      ctx.drawImage(img, dx, dy, dw, dh);

      const glowAlpha = isPlaying ? Math.min(0.24, 0.06 + energy * 0.2) : 0.05;
      const grad = ctx.createRadialGradient(w * 0.72, h * 0.25, 20, w * 0.72, h * 0.25, w * 0.7);
      grad.addColorStop(0, `rgba(255, 255, 255, ${glowAlpha})`);
      grad.addColorStop(1, "rgba(0, 0, 0, 0.22)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (release.aspectLabel.includes("2.39")) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.94)";
      ctx.fillRect(0, 0, w, 46);
      ctx.fillRect(0, h - 46, w, 46);
    }

    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, "rgba(0, 0, 0, 0.56)");
    scrim.addColorStop(0.28, "rgba(0, 0, 0, 0)");
    scrim.addColorStop(0.68, "rgba(0, 0, 0, 0)");
    scrim.addColorStop(1, "rgba(0, 0, 0, 0.84)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  };

  useEffect(() => {
    if (stageView !== "video" || localVideoActive || youtubeActive) return;
    if (!isPlaying) {
      drawCinemaFrame();
      return;
    }
    let rafId = 0;
    const loop = () => {
      drawCinemaFrame();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    stageView,
    localVideoActive,
    youtubeActive,
    forceStoryboard,
    isPlaying,
    activeCueIndex,
    cinemaImgVersion,
    cinemaMountVersion,
    release.audio.durationSec,
    release.aspectLabel,
    release.coverUrl,
  ]);

  useEffect(() => {
    if (!isPlaying && stageView === "video" && !localVideoActive && !youtubeActive) {
      drawCinemaFrame();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentTime,
    isPlaying,
    stageView,
    localVideoActive,
    youtubeActive,
    forceStoryboard,
    cinemaImgVersion,
    cinemaMountVersion,
  ]);

  const progressPct =
    release.audio.durationSec > 0
      ? Math.min(100, Math.max(0, (currentTime / release.audio.durationSec) * 100))
      : 0;

  const frameNumber = Math.floor(currentTime * 24);

  const seekFromPointer = (clientX: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    const ratio = rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0;
    const targetSec = ratio * release.audio.durationSec;
    handleStageSeek(targetSec);
    return targetSec;
  };

  const handleScrubberPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(".pin-dot")) return;
    draggingScrubberRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromPointer(e.clientX, e.currentTarget);
  };

  const handleScrubberPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingScrubberRef.current) return;
    seekFromPointer(e.clientX, e.currentTarget);
  };

  const handleScrubberPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingScrubberRef.current) return;
    draggingScrubberRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const targetSec = seekFromPointer(e.clientX, e.currentTarget);
    if (mode === "review") {
      setSelectedPinId(null);
      onOpenInlinePinAt(targetSec);
    }
  };

  const handleScrubberKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handleStageSeek(currentTime - 5);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleStageSeek(currentTime + 5);
    } else if (e.key === "Home") {
      e.preventDefault();
      handleStageSeek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      handleStageSeek(release.audio.durationSec);
    }
  };

  const soloedId = (["chords", "melody", "texture"] as const).find(
    (id) =>
      stemMix[id].enabled &&
      (["chords", "melody", "texture"] as const).filter((k) => stemMix[k].enabled).length === 1
  );

  const selectedPin = pins.find((p) => p.id === selectedPinId) ?? null;
  const lastPinRef = useRef<ReviewPin | null>(null);
  if (selectedPin) {
    lastPinRef.current = selectedPin;
  }
  const displayPin = selectedPin ?? lastPinRef.current;

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinNote.trim();
    if (!cleaned) return;
    onAddPin({
      releaseId: release.id,
      timestampSec: Number(draftTimestamp.toFixed(1)),
      category: pinCategory,
      author: pinAuthor.trim() || "Studio",
      note: cleaned,
      status: "Open",
    });
    setPinNote("");
    onCloseInlinePin();
  };

  return (
    <section id="studio-stage" className="stage-grid" aria-label="Release Stage and Stem Mixer">
      {/* Left: Cover Sleeve + Release Notes */}
      <div className="artwork-column">
        <div className="sleeve-frame">
          <div className={`vinyl-disc ${isPlaying ? "is-spinning" : ""}`} aria-hidden="true" />
          <div className="cover-card">
            {release.coverUrl.trim() ? (
              <img
                src={release.coverUrl}
                alt={`${release.title.trim() || "Unnamed"} cover artwork`}
              />
            ) : (
              <div className="cover-empty-state">
                <Film size={28} aria-hidden="true" style={{ opacity: 0.48 }} />
                <span>No Cover Artwork</span>
              </div>
            )}
          </div>
        </div>

        <div className="release-meta-pills">
          {release.catalogNo.trim() && (
            <span className="liquid-glass meta-pill">{release.catalogNo.trim()}</span>
          )}
          <span className="liquid-glass meta-pill">{release.kind}</span>
          {release.aspectLabel.trim() && (
            <span className="liquid-glass meta-pill">{release.aspectLabel.trim()}</span>
          )}
          {release.releaseDate.trim() && (
            <span className="liquid-glass meta-pill">{release.releaseDate.trim()}</span>
          )}
        </div>

        <p className="release-logline" style={!release.logline.trim() ? { opacity: 0.56 } : undefined}>
          {release.logline.trim() || "Add a logline or release notes in Drop Builder."}
        </p>
      </div>

      {/* Right: Liquid Glass Dual Stage + Stem Mixer */}
      <div className="liquid-glass glass-panel">
        <div className="panel-head-row">
          <div className="liquid-glass segmented-strip" role="tablist" aria-label="Stage view">
            {playbackSource !== "youtube" &&
              (playbackSource !== "video" || Boolean(release.audio.audioUrl?.trim())) && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={stageView === "audio"}
                  className={`seg-btn ${stageView === "audio" ? "is-active" : ""}`}
                  onClick={() => onStageViewChange("audio")}
                >
                  <Headphones size={14} aria-hidden="true" />
                  <span>{playbackSource === "audio" || playbackSource === "video" ? "Audio Track" : "Listen + Stems"}</span>
                </button>
              )}
            <button
              type="button"
              role="tab"
              aria-selected={stageView === "video"}
              className={`seg-btn ${stageView === "video" ? "is-active" : ""}`}
              onClick={() => onStageViewChange("video")}
            >
              <Film size={14} aria-hidden="true" />
              <span>Cinema Screen</span>
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {stageView === "video" && (Boolean(videoUrl) || Boolean(youtubeId)) && (
              <div className="field-label-row">
                <InfoTip
                  label="Storyboard Mode"
                  text="Switch between the live video screening and the studio's animated storyboard canvas with live scene captions."
                />
                <button
                  type="button"
                  className="liquid-glass btn-glass-pill"
                  style={{ padding: "5px 12px", fontSize: "0.75rem" }}
                  onClick={onToggleStoryboard}
                >
                  {forceStoryboard
                    ? videoUrl
                      ? "Film Screening"
                      : "YouTube Embed"
                    : "Storyboard Mode"}
                </button>
              </div>
            )}
            {(release.audio.bpm > 0 || release.audio.musicalKey.trim()) && (
              <div className="field-label-row">
                <InfoTip
                  label="BPM & Musical Key"
                  text="Tempo (beats per minute) and harmonic key of this score. When no external audio track is attached, you can solo or mix the 3 built-in instrument stems below."
                />
                <span className="tabular" style={{ fontSize: "0.78rem", color: "var(--fg-soft)" }}>
                  {[
                    release.audio.bpm > 0 ? `${release.audio.bpm} BPM` : "",
                    release.audio.musicalKey.trim(),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
            )}
          </div>
        </div>

        <SmoothCollapse open={stageView === "video"} exitMs={220} className="collapse-gap-18">
          <div className="cinema-frame">
            {localVideoActive ? (
              <div style={{ position: "relative", width: "100%", height: "100%", background: "#000000" }}>
                <video
                  key={videoUrl}
                  ref={stageVideoRef}
                  src={videoUrl}
                  poster={release.coverUrl.trim() || undefined}
                  playsInline
                  preload="metadata"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    background: "#000000",
                    cursor: "pointer",
                  }}
                  onClick={onTogglePlay}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      onVideoDuration(Math.round(dur));
                    }
                  }}
                  onTimeUpdate={(e) => {
                    if (!draggingScrubberRef.current) {
                      onVideoTime(e.currentTarget.currentTime);
                    }
                  }}
                  onPlay={() => onVideoState(true)}
                  onPause={() => onVideoState(false)}
                  onEnded={() => onVideoState(false, true)}
                  onError={onVideoError}
                />
                {!isPlaying && (
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label="Play short film"
                    style={{
                      position: "absolute",
                      inset: 0,
                      margin: "auto",
                      width: 60,
                      height: 60,
                      borderRadius: "9999px",
                      display: "grid",
                      placeItems: "center",
                      background: "rgba(0, 0, 0, 0.45)",
                      color: "#ffffff",
                      border: "1px solid rgba(255, 255, 255, 0.36)",
                      backdropFilter: "blur(8px)",
                      cursor: "pointer",
                    }}
                  >
                    <Play size={22} style={{ marginLeft: 3 }} />
                  </button>
                )}
              </div>
            ) : youtubeActive ? (
              <iframe
                key={youtubeId}
                ref={youtubeIframeRef}
                onLoad={startYouTubeListening}
                src={`https://www.youtube.com/embed/${youtubeId}?rel=0&enablejsapi=1&playsinline=1&widgetid=1&origin=${encodeURIComponent(window.location.origin)}`}
                title={`${release.title} trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <button
                type="button"
                className="cinema-canvas-btn"
                onClick={onTogglePlay}
                aria-label={isPlaying ? "Pause screening room" : "Play screening room"}
              >
                <canvas ref={setCinemaCanvasRef} className="cinema-canvas" />
                <div className="cinema-overlay">
                  <div className="cinema-hud-top">
                    <span>
                      {[
                        "SCREENING ROOM",
                        release.aspectLabel.trim(),
                        `FRM ${String(frameNumber).padStart(4, "0")}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span>
                      {isPlaying ? "PLAYING" : "PAUSED · CLICK TO PLAY"} ·{" "}
                      {formatTimecode(currentTime, true)}
                    </span>
                  </div>
                  {activeCue && (
                    <div className="cinema-caption">
                      <span className="cinema-cue-tag">{activeCue.label}</span>
                      <span>{activeCue.text}</span>
                    </div>
                  )}
                </div>
              </button>
            )}
          </div>
        </SmoothCollapse>

        {/* Transport + Monochrome Waveform */}
        <div className="transport-row">
          <button
            type="button"
            className="play-circle-white"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause playback" : "Start playback"}
          >
            {isPlaying ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
          </button>

          <button
            type="button"
            className="liquid-glass-circle icon-circle-sm"
            onClick={() => handleStageSeek(currentTime - 5)}
            title="Back 5 seconds (J)"
            aria-label="Rewind 5 seconds"
          >
            <RotateCcw size={15} />
          </button>

          <button
            type="button"
            className="liquid-glass-circle icon-circle-sm"
            onClick={() => handleStageSeek(currentTime + 5)}
            title="Forward 5 seconds (L)"
            aria-label="Forward 5 seconds"
          >
            <RotateCw size={15} />
          </button>

          <div className="waveform-box">
            <canvas ref={waveCanvasRef} className="waveform-canvas" />
          </div>
        </div>

        {/* Scrubber + Review Pins */}
        <div>
          <div
            className="scrubber-wrap"
            onPointerDown={handleScrubberPointerDown}
            onPointerMove={handleScrubberPointerMove}
            onPointerUp={handleScrubberPointerUp}
            onPointerCancel={handleScrubberPointerUp}
            onKeyDown={handleScrubberKeyDown}
            role="slider"
            aria-label={
              mode === "review"
                ? "Playback scrubber, click to seek and pin a review note"
                : "Playback scrubber"
            }
            aria-valuemin={0}
            aria-valuemax={release.audio.durationSec}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
          >
            <div className="scrubber-track">
              <div
                className="scrubber-fill"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
              {mode === "review" &&
                pins.map((pin) => {
                  const leftPct =
                    release.audio.durationSec > 0
                      ? Math.min(99, Math.max(1, (pin.timestampSec / release.audio.durationSec) * 100))
                      : 0;
                  const isSelected = selectedPinId === pin.id;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      className={`pin-dot ${pin.status === "Resolved" ? "is-resolved" : "is-open"} ${
                        isSelected ? "is-selected" : ""
                      }`}
                      style={{ left: `${leftPct}%` }}
                      title={`${formatTimecode(pin.timestampSec, true)} (${pin.author}): ${pin.note}`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onSeek(pin.timestampSec);
                        onCloseInlinePin();
                        setSelectedPinId((prev) => (prev === pin.id ? null : pin.id));
                      }}
                      aria-label={`Jump to review note at ${formatTimecode(pin.timestampSec)}`}
                    />
                  );
                })}
            </div>
          </div>

          <div className="timecode-row">
            <span>{formatTimecode(currentTime, mode === "review")}</span>
            {mode === "review" ? (
              <button
                type="button"
                className="pin-time-btn"
                onClick={() => {
                  setSelectedPinId(null);
                  onOpenInlinePinAt(currentTime);
                }}
              >
                <Pin size={11} style={{ marginRight: 5, verticalAlign: "-1px" }} />
                Pin Note at {formatTimecode(currentTime, true)} (N)
              </button>
            ) : (
              <span>
                {playbackSource === "video"
                  ? "Short Film Screening"
                  : playbackSource === "audio"
                    ? "External Audio Track"
                    : playbackSource === "youtube"
                      ? "YouTube Screening"
                      : playbackSource === "stems"
                        ? "Studio Stem Synth"
                        : "No Media Attached"}
              </span>
            )}
            <span>{formatTimecode(release.audio.durationSec)}</span>
          </div>

          <SmoothCollapse open={mode === "review" && inlinePinOpen} exitMs={190}>
            <form className="liquid-glass-overlay inline-pin-popover" onSubmit={handleInlineSubmit}>
              <div className="inline-pin-head">
                <div className="field-label-row">
                  <InfoTip
                    label="Inline Review Pin"
                    text="Drops a timestamped pin at this exact second on the playback bar. Pick a category, enter your name, and save."
                  />
                  <span className="tabular" style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                    New Pin at {formatTimecode(draftTimestamp, true)}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <select
                    className="select-pill"
                    style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                    value={pinCategory}
                    onChange={(e) => setPinCategory(e.target.value as ReviewCategory)}
                    aria-label="Inline pin category"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="input-pill"
                    style={{ width: 100, padding: "4px 10px", fontSize: "0.78rem" }}
                    value={pinAuthor}
                    onChange={(e) => {
                      setPinAuthor(e.target.value);
                      try {
                        localStorage.setItem("tmd_reviewer_name_v1", e.target.value);
                      } catch {
                        // Ignore storage quota errors
                      }
                    }}
                    placeholder="Name"
                    aria-label="Inline pin author"
                  />
                  <button
                    type="button"
                    className="liquid-glass-circle icon-circle-sm"
                    style={{ width: 28, height: 28 }}
                    onClick={onCloseInlinePin}
                    aria-label="Close inline pin composer"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="text"
                  className="input-pill"
                  style={{ flex: "1 1 180px", minWidth: 0 }}
                  autoFocus
                  placeholder="What needs adjusting at this moment?"
                  value={pinNote}
                  onChange={(e) => setPinNote(e.target.value)}
                  aria-label="Inline review note"
                />
                <button type="submit" className="btn-white-pill">
                  Save Pin
                </button>
              </div>
            </form>
          </SmoothCollapse>

          <SmoothCollapse
            open={mode === "review" && Boolean(selectedPin) && !inlinePinOpen}
            exitMs={190}
          >
            {displayPin && (
              <div
                className="liquid-glass-overlay inline-pin-popover"
                role="region"
                aria-label="Selected review pin"
              >
                <div className="inline-pin-head">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="pin-time-btn">{formatTimecode(displayPin.timestampSec, true)}</span>
                    <span className="tabular" style={{ fontSize: "0.76rem", color: "var(--fg-soft)" }}>
                      {displayPin.category} · {displayPin.author}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      className={`pin-status-btn ${displayPin.status === "Resolved" ? "is-resolved" : ""}`}
                      onClick={() => onTogglePinStatus(displayPin.id)}
                    >
                      {displayPin.status === "Resolved" && <Check size={12} />}
                      <span>{displayPin.status === "Resolved" ? "Resolved" : "Mark Resolved"}</span>
                    </button>
                    <button
                      type="button"
                      className="liquid-glass-circle icon-circle-sm"
                      style={{ width: 28, height: 28 }}
                      onClick={() => setSelectedPinId(null)}
                      aria-label="Dismiss selected pin"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: "0.86rem", lineHeight: 1.5 }}>{displayPin.note}</p>
              </div>
            )}
          </SmoothCollapse>
        </div>

        {/* 3-Stem Mixer (only for built-in multi-stem studio previews) */}
        {playbackSource === "stems" && (
          <div className="stems-row" aria-label="Interactive audio stems">
            {release.stems.map((stem) => {
              const channel = stemMix[stem.id];
              const active = channel.enabled;
              const isSoloed = soloedId === stem.id;
              return (
                <div key={stem.id} className={`liquid-glass stem-chip ${active ? "" : "is-muted"}`}>
                  <div className="stem-chip-top">
                    <button
                      type="button"
                      className="stem-toggle-btn"
                      onClick={() => onToggleStem(stem.id)}
                      aria-pressed={active}
                      aria-label={`${active ? "Mute" : "Unmute"} ${stem.label}`}
                    >
                      {active ? <Volume2 size={13} /> : <VolumeX size={13} />}
                      <span>{stem.label}</span>
                    </button>
                    <button
                      type="button"
                      className={`stem-solo-tag ${isSoloed ? "is-active" : ""}`}
                      onClick={() => onSoloStem(stem.id)}
                      aria-pressed={isSoloed}
                      title={`Solo ${stem.label}`}
                    >
                      SOLO
                    </button>
                  </div>
                  <span className="stem-chip-sub">{stem.detail}</span>
                  <label className="stem-fader-row" aria-label={`${stem.label} volume`}>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(channel.volume * 100)}
                      onChange={(e) => onStemVolume(stem.id, Number(e.target.value) / 100)}
                      className="stem-slider"
                    />
                    <span className="stem-vol-pct">{Math.round(channel.volume * 100)}%</span>
                  </label>
                </div>
              );
            })}
          </div>
        )}

        {/* Synced Cues */}
        {release.cues.length > 0 && (
          <div className="cues-box">
            <div className="cue-pills">
              {release.cues.map((cue) => {
                const isCurrent = activeCue?.timeSec === cue.timeSec;
                return (
                  <button
                    key={`${cue.timeSec}-${cue.label}`}
                    type="button"
                    className={`cue-pill ${isCurrent ? "is-active" : ""}`}
                    onClick={() => onSeek(cue.timeSec)}
                  >
                    {cue.label}
                  </button>
                );
              })}
            </div>
            {activeCue && <p className="cue-active-text">{activeCue.text}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
