import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  DEFAULT_STEM_MIX,
  StudioStemEngine,
  type StemMixState,
} from "./audio/stemEngine";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CreditsAndLinks } from "./components/CreditsAndLinks";
import { DropBuilderDrawer } from "./components/DropBuilderDrawer";
import { HeroStage } from "./components/HeroStage";
import { HeroViewport } from "./components/HeroViewport";
import { PressKitModal } from "./components/PressKitModal";
import { ReviewPanel } from "./components/ReviewPanel";
import { StudioShelf } from "./components/StudioShelf";
import { DEFAULT_RELEASES, DEFAULT_REVIEW_PINS } from "./data/releases";
import { usePresence } from "./hooks/usePresence";
import { deleteLocalMediaBlob, loadLocalMediaUrl } from "./lib/localMediaDb";
import { isSupabaseConfigured } from "./lib/supabase";
import {
  createSharedSessionInDb,
  deleteReleaseInDb,
  deleteReleasesInDb,
  deleteReviewPinInDb,
  fetchReleasesFromDb,
  fetchReviewPinsFromDb,
  fetchSharedSessionFromDb,
  insertReviewPinInDb,
  resetCatalogInDb,
  subscribeToStudioRealtime,
  updateReviewPinStatusInDb,
  upsertReleaseInDb,
} from "./services/releaseRoomApi";
import type { ReleaseItem, ReviewPin, StudioMode } from "./types/release";
import {
  copyToClipboard,
  decodeSharePayload,
  downloadTextFile,
  encodeSharePayload,
  extractYouTubeId,
  formatReviewMarkdown,
  formatTimecode,
  getReleasePlaybackSource,
  getReleaseSourceTag,
  isEmptyDraftRelease,
  sanitizeReleaseForShare,
} from "./utils/shareState";

const STORAGE_RELEASES_KEY = "tmd_release_room_custom_v1";
const STORAGE_DELETED_DEFAULTS_KEY = "tmd_release_room_deleted_defaults_v1";
const STORAGE_PINS_KEY = "tmd_release_room_pins_v1";
const STORAGE_ACTIVE_ID_KEY = "tmd_release_room_active_id_v1";
const DEFAULT_IDS = new Set(DEFAULT_RELEASES.map((r) => r.id));

type PanelId = "cinema" | "review" | "credits" | "catalog";

const PANEL_LABELS: Record<PanelId, string> = {
  cinema: "Cinema",
  review: "Review",
  credits: "Credits",
  catalog: "Catalog",
};

function readDeletedDefaultIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_DELETED_DEFAULTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === "string")) : new Set();
  } catch {
    return new Set();
  }
}

function writeDeletedDefaultIds(ids: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_DELETED_DEFAULTS_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeWithDefaults(dbOrCustom: ReleaseItem[], deletedDefaults = new Set<string>()): ReleaseItem[] {
  const merged = DEFAULT_RELEASES.filter((r) => !deletedDefaults.has(r.id));
  dbOrCustom.forEach((item) => {
    const idx = merged.findIndex((r) => r.id === item.id);
    if (idx >= 0) merged[idx] = item;
    else merged.unshift(item);
  });
  return merged.length > 0 ? merged : [...DEFAULT_RELEASES];
}

function PanelTabs({
  current,
  openPanels,
  onOpen,
  onCloseSelf,
}: {
  current: PanelId;
  openPanels: PanelId[];
  onOpen: (name: PanelId) => void;
  onCloseSelf: () => void;
}) {
  return (
    <div className="panel-tabs-bar">
      <nav className="panel-tabs" aria-label="Studio panels">
        {(["cinema", "review", "credits", "catalog"] as const).map((id) => {
          const isOpen = openPanels.includes(id);
          const isCurrent = current === id;
          return (
            <button
              key={id}
              type="button"
              className={`panel-tab-btn ${isCurrent ? "is-current" : isOpen ? "is-open" : ""}`}
              aria-pressed={isOpen}
              onClick={() => onOpen(id)}
            >
              {PANEL_LABELS[id]}
            </button>
          );
        })}
      </nav>
      <button
        type="button"
        className="liquid-glass-circle icon-circle-sm panel-close-btn"
        onClick={onCloseSelf}
        aria-label={`Close ${PANEL_LABELS[current]} panel`}
        title={`Close ${PANEL_LABELS[current]}`}
      >
        <X size={14} />
      </button>
    </div>
  );
}

export function App() {
  const [releases, setReleases] = useState<ReleaseItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_RELEASES_KEY);
      const custom: ReleaseItem[] = saved ? JSON.parse(saved) : [];
      return mergeWithDefaults(custom, readDeletedDefaultIds());
    } catch {
      return DEFAULT_RELEASES;
    }
  });

  const [pins, setPins] = useState<ReviewPin[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PINS_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_REVIEW_PINS;
    } catch {
      return DEFAULT_REVIEW_PINS;
    }
  });

  const [activeReleaseId, setActiveReleaseId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_ID_KEY) || DEFAULT_RELEASES[0].id;
    } catch {
      return DEFAULT_RELEASES[0].id;
    }
  });
  const [mode, setMode] = useState<StudioMode>("premiere");
  const [stageView, setStageView] = useState<"audio" | "video">("audio");
  const [builderOpen, setBuilderOpen] = useState(false);
  const [pressKitOpen, setPressKitOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [openPanels, setOpenPanels] = useState<PanelId[]>([]);
  const [panelOrder, setPanelOrder] = useState<PanelId[]>([
    "cinema",
    "review",
    "credits",
    "catalog",
  ]);

  const blurFocusedInsideWorkspace = useCallback((panelName?: PanelId) => {
    const activeEl = document.activeElement;
    if (!(activeEl instanceof HTMLElement)) return;
    const card = activeEl.closest(".workspace-card");
    if (!card) return;
    if (!panelName || card.classList.contains(`card-${panelName}`)) {
      activeEl.blur();
    }
  }, []);

  const [rimPulses, setRimPulses] = useState<Record<PanelId, number>>({
    cinema: 0,
    review: 0,
    credits: 0,
    catalog: 0,
  });
  const rimPulseSeqRef = useRef(0);

  const triggerRimGlow = useCallback((name: PanelId) => {
    const seq = ++rimPulseSeqRef.current;
    setRimPulses((prev) => ({ ...prev, [name]: seq }));
  }, []);

  const clearRimGlow = useCallback((name: PanelId, seq: number) => {
    setRimPulses((prev) => (prev[name] === seq ? { ...prev, [name]: 0 } : prev));
  }, []);

  const focusPanel = useCallback((name: PanelId) => {
    setPanelOrder((order) =>
      order[order.length - 1] === name ? order : [...order.filter((p) => p !== name), name]
    );
  }, []);

  const showPanel = useCallback(
    (name: PanelId) => {
      focusPanel(name);
      setOpenPanels((open) => {
        if (window.matchMedia("(max-width: 760px)").matches) {
          open.filter((p) => p !== name).forEach((p) => blurFocusedInsideWorkspace(p));
          return open.length === 1 && open[0] === name ? open : [name];
        }
        return open.includes(name) ? open : [...open, name];
      });
    },
    [focusPanel, blurFocusedInsideWorkspace]
  );

  const handlePanelTabClick = useCallback(
    (name: PanelId) => {
      if (openPanels.includes(name)) {
        focusPanel(name);
        triggerRimGlow(name);
        return;
      }
      showPanel(name);
    },
    [openPanels, focusPanel, triggerRimGlow, showPanel]
  );

  const togglePanel = useCallback(
    (name: PanelId) => {
      setOpenPanels((open) => {
        if (open.includes(name)) {
          blurFocusedInsideWorkspace(name);
          setRimPulses((prev) => (prev[name] ? { ...prev, [name]: 0 } : prev));
          return open.filter((p) => p !== name);
        }
        focusPanel(name);
        if (window.matchMedia("(max-width: 760px)").matches) {
          open.forEach((p) => blurFocusedInsideWorkspace(p));
          return [name];
        }
        return [...open, name];
      });
    },
    [focusPanel, blurFocusedInsideWorkspace]
  );

  const closePanel = useCallback(
    (name: PanelId) => {
      blurFocusedInsideWorkspace(name);
      setRimPulses((prev) => (prev[name] ? { ...prev, [name]: 0 } : prev));
      setOpenPanels((open) => open.filter((p) => p !== name));
    },
    [blurFocusedInsideWorkspace]
  );

  const closePanels = useCallback(() => {
    blurFocusedInsideWorkspace();
    setRimPulses({ cinema: 0, review: 0, credits: 0, catalog: 0 });
    setOpenPanels([]);
  }, [blurFocusedInsideWorkspace]);

  const [inlinePinOpen, setInlinePinOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    meta?: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);
  const lastConfirmRef = useRef(confirmState);
  if (confirmState) {
    lastConfirmRef.current = confirmState;
  }
  const displayConfirm = confirmState ?? lastConfirmRef.current;
  const [toast, setToast] = useState<string | null>(null);
  const [renderedToast, setRenderedToast] = useState<string>("");

  const shortcutsPresence = usePresence(shortcutsOpen, 240);
  const toastPresence = usePresence(Boolean(toast), 220);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [draftTimestamp, setDraftTimestamp] = useState(0);
  const [stemMix, setStemMix] = useState<StemMixState>(DEFAULT_STEM_MIX);
  const [forceStoryboard, setForceStoryboard] = useState(false);
  const [seekSignal, setSeekSignal] = useState<{ seq: number; sec: number }>({ seq: 0, sec: 0 });

  const engineRef = useRef<StudioStemEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prevReleaseIdRef = useRef<string>(activeReleaseId);
  const prevYoutubeIdRef = useRef<string | null>(null);
  const prevVideoUrlRef = useRef<string>("");
  const prevPlaybackSourceRef = useRef<string>("stems");
  const builderOpenRef = useRef(builderOpen);
  builderOpenRef.current = builderOpen;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const notify = useCallback((message: string) => {
    setRenderedToast(message);
    setToast(message);
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const hydrateLocalMedia = useCallback(async (items: ReleaseItem[]): Promise<ReleaseItem[]> => {
    return Promise.all(
      items.map(async (rel) => {
        let next = rel;
        if (rel.localVideoKey && (!rel.videoUrl || rel.videoUrl.startsWith("blob:"))) {
          const restored = await loadLocalMediaUrl(rel.localVideoKey);
          if (restored) {
            next = { ...next, videoUrl: restored };
          }
        }
        if (
          rel.audio.localAudioKey &&
          (!rel.audio.audioUrl || rel.audio.audioUrl.startsWith("blob:"))
        ) {
          const restoredAudio = await loadLocalMediaUrl(rel.audio.localAudioKey);
          if (restoredAudio) {
            next = {
              ...next,
              audio: { ...next.audio, audioUrl: restoredAudio },
            };
          }
        }
        return next;
      })
    );
  }, []);

  // Re-hydrate local video/audio blobs from IndexedDB on startup
  useEffect(() => {
    let active = true;
    void hydrateLocalMedia(releases).then((hydrated) => {
      if (!active) return;
      const changed = hydrated.some((h, idx) => h !== releases[idx]);
      if (changed) {
        setReleases(hydrated);
      }
    });
    return () => {
      active = false;
    };
    // Run once on mount to re-hydrate persisted IndexedDB blobs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync studio releases and review pins with Supabase + subscribe to realtime updates
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;

    const mergeIncomingWithLocal = async (dbReleases: ReleaseItem[]) => {
      let localMap = new Map<string, ReleaseItem>();
      try {
        const saved = localStorage.getItem(STORAGE_RELEASES_KEY);
        const custom: ReleaseItem[] = saved ? JSON.parse(saved) : [];
        localMap = new Map(custom.map((r) => [r.id, r]));
      } catch {
        // Ignore storage read errors
      }
      const merged = dbReleases.map((dbRel) => {
        const localRel = localMap.get(dbRel.id);
        if (!localRel) return dbRel;
        return {
          ...dbRel,
          localVideoKey: dbRel.localVideoKey || localRel.localVideoKey,
          audio: {
            ...dbRel.audio,
            localAudioKey: dbRel.audio.localAudioKey || localRel.audio.localAudioKey,
          },
        };
      });
      return hydrateLocalMedia(merged);
    };

    const loadFromDb = async () => {
      const [dbReleases, dbPins] = await Promise.all([
        fetchReleasesFromDb(),
        fetchReviewPinsFromDb(),
      ]);
      if (!active) return;

      if (dbReleases && dbReleases.length > 0) {
        const hydrated = await mergeIncomingWithLocal(dbReleases);
        if (active && !builderOpenRef.current) {
          setReleases(hydrated);
        }
      } else if (dbReleases && dbReleases.length === 0) {
        await Promise.all(
          DEFAULT_RELEASES.map((rel, idx) => upsertReleaseInDb(rel, true, idx + 1))
        );
      }

      if (dbPins && dbPins.length > 0) {
        setPins(dbPins);
      }
    };

    void loadFromDb();

    const unsubscribe = subscribeToStudioRealtime({
      onReleaseChange: () => {
        if (builderOpenRef.current) return;
        void fetchReleasesFromDb().then(async (dbReleases) => {
          if (active && !builderOpenRef.current && dbReleases && dbReleases.length > 0) {
            const hydrated = await mergeIncomingWithLocal(dbReleases);
            if (active && !builderOpenRef.current) {
              setReleases(hydrated);
            }
          }
        });
      },
      onPinChange: () => {
        void fetchReviewPinsFromDb().then((dbPins) => {
          if (active && dbPins) {
            setPins(dbPins);
          }
        });
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hydrateLocalMedia]);

  // Dismiss all open workspace panels when clicking empty background outside cards & controls
  useEffect(() => {
    if (openPanels.length === 0) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          ".workspace-card, .hero-nav-pill, .mobile-release-bar .nav-select-pill, .release-switcher-menu, .release-switcher-trigger, .circle-action-btn, .hero-capsule, .overlay-backdrop, .modal-center-wrap, .toast-pill, .info-popover, .info-tip-btn"
        )
      ) {
        return;
      }
      closePanels();
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [openPanels.length, closePanels]);

  // Hydrate shared release / review links on mount (supports ?share=, ?drop=, ?review=, ?mode=, and #drop=/#review=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get("mode");
    const dropParam = params.get("drop");
    const reviewParam = params.get("review");
    const shareParam = params.get("share");

    if (modeParam === "review") {
      setMode("review");
      showPanel("review");
    } else if (modeParam === "cinema") {
      showPanel("cinema");
    } else if (modeParam === "builder") {
      setBuilderOpen(true);
    }

    if (dropParam) {
      setActiveReleaseId(dropParam);
    }
    if (reviewParam) {
      setActiveReleaseId(reviewParam);
      setMode("review");
      showPanel("review");
    }

    if (shareParam) {
      void fetchSharedSessionFromDb(shareParam).then((session) => {
        if (!session) {
          notify("That shared studio link was not found or expired.");
          return;
        }
        setActiveReleaseId(session.releaseId);
        if (session.mode === "review") {
          setMode("review");
          showPanel("review");
        }
      });
    }

    const hash = window.location.hash;
    if (hash.startsWith("#drop=") || hash.startsWith("#review=")) {
      const isReviewHash = hash.startsWith("#review=");
      const token = hash.split("=")[1];
      const decoded = decodeSharePayload(token);
      if (decoded?.release) {
        const sharedRel = decoded.release;
        setReleases((prev) => {
          const exists = prev.some((r) => r.id === sharedRel.id);
          return exists
            ? prev.map((r) => (r.id === sharedRel.id ? sharedRel : r))
            : [sharedRel, ...prev];
        });
        setActiveReleaseId(sharedRel.id);
      }
      if (decoded?.pins) {
        const incoming = decoded.pins;
        setPins((prev) => {
          const incomingIds = new Set(incoming.map((p) => p.id));
          return [...incoming, ...prev.filter((p) => !incomingIds.has(p.id))];
        });
      }
      if (isReviewHash || decoded?.pins) {
        setMode("review");
        showPanel("review");
      }
    }
  }, [showPanel]);

  const activeRelease = useMemo(
    () => releases.find((r) => r.id === activeReleaseId) ?? releases[0],
    [releases, activeReleaseId]
  );
  const playbackSource = useMemo(() => getReleasePlaybackSource(activeRelease), [activeRelease]);
  const activeYoutubeId = useMemo(
    () => extractYouTubeId(activeRelease.youtubeUrl),
    [activeRelease.youtubeUrl]
  );

  const activeVideoUrl = activeRelease.videoUrl?.trim() || "";

  // Persist active release ID across refreshes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeRelease.id);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeRelease.id]);

  // Persist custom releases and pins locally as instant cache / offline fallback
  useEffect(() => {
    try {
      const defaultsById = new Map(DEFAULT_RELEASES.map((r) => [r.id, JSON.stringify(r)]));
      const changed = releases
        .filter((r) => defaultsById.get(r.id) !== JSON.stringify(r))
        .map((r) => ({
          ...r,
          videoUrl: r.videoUrl?.startsWith("blob:") ? undefined : r.videoUrl,
          audio: {
            ...r.audio,
            audioUrl: r.audio.audioUrl?.startsWith("blob:") ? undefined : r.audio.audioUrl,
          },
        }));
      localStorage.setItem(STORAGE_RELEASES_KEY, JSON.stringify(changed));
    } catch {
      // Ignore storage quota errors
    }
  }, [releases]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PINS_KEY, JSON.stringify(pins));
    } catch {
      // Ignore storage quota errors
    }
  }, [pins]);

  // Initialize Web Audio stem engine once
  useEffect(() => {
    const engine = new StudioStemEngine(activeRelease.audio, {
      onTimeUpdate: (t) => setCurrentTime(t),
      onEnded: () => {
        setIsPlaying(false);
        setCurrentTime(0);
      },
      onError: (msg) => notify(msg),
      onDurationChange: (detectedSec) => {
        setReleases((prev) =>
          prev.map((rel) =>
            rel.id === prevReleaseIdRef.current && rel.audio.durationSec !== detectedSec
              ? {
                  ...rel,
                  runtimeLabel: formatTimecode(detectedSec),
                  audio: { ...rel.audio, durationSec: detectedSec },
                }
              : rel
          )
        );
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update audio profile and stage mode when active release or its media source changes
  useEffect(() => {
    if (!engineRef.current) return;
    const switchingRelease = prevReleaseIdRef.current !== activeRelease.id;
    const ytChanged = prevYoutubeIdRef.current !== activeYoutubeId;
    const videoChanged = prevVideoUrlRef.current !== activeVideoUrl;
    const sourceChanged = prevPlaybackSourceRef.current !== playbackSource;

    prevReleaseIdRef.current = activeRelease.id;
    prevYoutubeIdRef.current = activeYoutubeId;
    prevVideoUrlRef.current = activeVideoUrl;
    prevPlaybackSourceRef.current = playbackSource;

    engineRef.current.setProfile(activeRelease.audio, !switchingRelease);

    if (switchingRelease) {
      setIsPlaying(false);
      setCurrentTime(0);
      setDraftTimestamp(0);
      setInlinePinOpen(false);
      setForceStoryboard(false);
      setStageView(activeVideoUrl || activeYoutubeId ? "video" : "audio");
    } else if (videoChanged || ytChanged || sourceChanged) {
      if ((playbackSource === "youtube" || playbackSource === "video") && isPlayingRef.current) {
        engineRef.current.pause();
        setIsPlaying(false);
      }
      if (activeVideoUrl || activeYoutubeId) {
        setStageView("video");
        setForceStoryboard(false);
      } else if (playbackSource === "audio" || playbackSource === "none") {
        setStageView("audio");
      }
    }
  }, [
    activeRelease.id,
    activeRelease.audio,
    activeVideoUrl,
    activeYoutubeId,
    playbackSource,
  ]);

  // Pause video/YouTube playback if Cinema closes while video is active
  useEffect(() => {
    if (
      (playbackSource === "youtube" || playbackSource === "video") &&
      !forceStoryboard &&
      isPlaying &&
      !openPanels.includes("cinema")
    ) {
      engineRef.current?.pause();
      setIsPlaying(false);
    }
  }, [openPanels, playbackSource, forceStoryboard, isPlaying]);

  useEffect(() => {
    engineRef.current?.setMix(stemMix);
  }, [stemMix]);

  const handleNavSection = useCallback(
    (sectionId: string) => {
      const panel: PanelId = sectionId.includes("review")
        ? "review"
        : sectionId.includes("catalog")
          ? "catalog"
          : sectionId.includes("credits")
            ? "credits"
            : "cinema";
      togglePanel(panel);
      if (panel === "review") setMode("review");
      if (panel === "catalog") setMode("premiere");
    },
    [togglePanel]
  );

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (playbackSource === "none") {
      engine?.pause();
      setIsPlaying(false);
      notify("Add a YouTube link or upload an audio track in Drop Builder to play this drop.");
      setBuilderOpen(true);
      return;
    }

    if (playbackSource === "video") {
      if (!forceStoryboard) {
        if (isPlaying) {
          engine?.pause();
          setIsPlaying(false);
        } else {
          setStageView("video");
          showPanel("cinema");
          setIsPlaying(true);
          if (activeRelease.audio.audioUrl?.trim() && engine) {
            void engine.play();
          }
        }
        return;
      }
      if (!engine) return;
      if (isPlaying) {
        engine.pause();
        setIsPlaying(false);
      } else {
        void engine.play({ silent: !activeRelease.audio.audioUrl?.trim() });
        setIsPlaying(true);
      }
      return;
    }

    if (playbackSource === "youtube") {
      if (!forceStoryboard) {
        if (isPlaying) {
          setIsPlaying(false);
        } else {
          setStageView("video");
          showPanel("cinema");
          setIsPlaying(true);
        }
        return;
      }
      if (!engine) return;
      if (isPlaying) {
        engine.pause();
        setIsPlaying(false);
      } else {
        void engine.play({ silent: true });
        setIsPlaying(true);
      }
      return;
    }

    if (!engine) return;
    if (isPlaying) {
      engine.pause();
      setIsPlaying(false);
    } else {
      void engine.play();
      setIsPlaying(true);
    }
  }, [isPlaying, playbackSource, forceStoryboard, showPanel, notify]);

  const handleSeek = useCallback(
    (sec: number) => {
      const maxDur = activeRelease.audio.durationSec;
      const clamped = maxDur > 0 ? Math.max(0, Math.min(maxDur, sec)) : Math.max(0, sec);
      engineRef.current?.seek(clamped);
      setCurrentTime(clamped);
      setDraftTimestamp(clamped);
      setSeekSignal((prev) => ({ seq: prev.seq + 1, sec: clamped }));
    },
    [activeRelease.audio.durationSec]
  );

  const handleVideoTime = useCallback(
    (sec: number) => {
      if (playbackSource === "video" && !forceStoryboard) {
        setCurrentTime(sec);
      }
    },
    [playbackSource, forceStoryboard]
  );

  const handleVideoState = useCallback(
    (playing: boolean, ended?: boolean) => {
      if (playbackSource !== "video" || forceStoryboard) return;
      setIsPlaying(playing);
      if (ended) {
        engineRef.current?.pause();
        setCurrentTime(0);
        setDraftTimestamp(0);
      }
    },
    [playbackSource, forceStoryboard]
  );

  const handleVideoError = useCallback(() => {
    engineRef.current?.pause();
    setIsPlaying(false);
    notify("Could not play that video file in the browser. Try an H.264 MP4 or WebM file.");
  }, [notify]);

  const syncActiveDuration = useCallback((durationSec: number) => {
    if (durationSec <= 0) return;
    setReleases((prev) =>
      prev.map((rel) =>
        rel.id === prevReleaseIdRef.current &&
        (rel.audio.durationSec <= 0 || Math.abs(rel.audio.durationSec - durationSec) >= 2)
          ? {
              ...rel,
              runtimeLabel: formatTimecode(durationSec),
              audio: { ...rel.audio, durationSec },
            }
          : rel
      )
    );
  }, []);

  const handleYouTubeTime = useCallback(
    (sec: number) => {
      if (playbackSource === "youtube" && !forceStoryboard) {
        setCurrentTime(sec);
      }
    },
    [playbackSource, forceStoryboard]
  );

  const handleYouTubeState = useCallback(
    (playing: boolean, ended?: boolean) => {
      if (playbackSource !== "youtube" || forceStoryboard) return;
      setIsPlaying(playing);
      if (ended) {
        setCurrentTime(0);
        setDraftTimestamp(0);
      }
    },
    [playbackSource, forceStoryboard]
  );

  const handleToggleStoryboard = useCallback(() => {
    if ((playbackSource === "youtube" || playbackSource === "video") && isPlaying) {
      engineRef.current?.pause();
      setIsPlaying(false);
    }
    setForceStoryboard((prev) => !prev);
  }, [playbackSource, isPlaying]);

  const handleToggleStem = (id: "chords" | "melody" | "texture") => {
    setStemMix((prev) => ({
      ...prev,
      [id]: { ...prev[id], enabled: !prev[id].enabled },
    }));
  };

  const handleSoloStem = (id: "chords" | "melody" | "texture") => {
    setStemMix((prev) => {
      const othersMuted = (["chords", "melody", "texture"] as const)
        .filter((k) => k !== id)
        .every((k) => !prev[k].enabled);
      if (prev[id].enabled && othersMuted) {
        return {
          chords: { ...prev.chords, enabled: true },
          melody: { ...prev.melody, enabled: true },
          texture: { ...prev.texture, enabled: true },
        };
      }
      return {
        chords: { ...prev.chords, enabled: id === "chords" },
        melody: { ...prev.melody, enabled: id === "melody" },
        texture: { ...prev.texture, enabled: id === "texture" },
      };
    });
  };

  const handleStemVolume = (id: "chords" | "melody" | "texture", volume: number) => {
    setStemMix((prev) => ({
      ...prev,
      [id]: {
        enabled: volume > 0 ? true : prev[id].enabled,
        volume,
      },
    }));
  };

  const activePins = useMemo(
    () => pins.filter((p) => p.releaseId === activeRelease.id),
    [pins, activeRelease.id]
  );

  const openPinCount = useMemo(
    () => activePins.filter((p) => p.status === "Open").length,
    [activePins]
  );

  const handleAddPin = (input: Omit<ReviewPin, "id" | "createdAt">) => {
    const created: ReviewPin = {
      ...input,
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setPins((prev) => [...prev, created]);
    void insertReviewPinInDb(created);
    notify(`Pinned ${created.category} note at ${created.timestampSec.toFixed(1)}s.`);
  };

  const handleTogglePinStatus = (id: string) => {
    const target = pins.find((p) => p.id === id);
    const nextStatus = target?.status === "Open" ? "Resolved" : "Open";
    setPins((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: nextStatus } : p))
    );
    void updateReviewPinStatusInDb(id, nextStatus);
  };

  const handleDeletePin = (id: string) => {
    setPins((prev) => prev.filter((p) => p.id !== id));
    void deleteReviewPinInDb(id);
    notify("Removed review pin.");
  };

  const upsertReleaseState = useCallback((next: ReleaseItem) => {
    setReleases((prev) => {
      const exists = prev.some((r) => r.id === next.id);
      return exists ? prev.map((r) => (r.id === next.id ? next : r)) : [next, ...prev];
    });
    setActiveReleaseId(next.id);
  }, []);

  const handleSaveRelease = useCallback(
    (next: ReleaseItem) => {
      upsertReleaseState(next);
      void upsertReleaseInDb(next, DEFAULT_IDS.has(next.id));
    },
    [upsertReleaseState]
  );

  const performDeleteRelease = (
    id: string,
    options?: { isTempBlank?: boolean; restoreId?: string }
  ) => {
    const target = releases.find((r) => r.id === id);
    if (!target) return;
    if (options?.isTempBlank) {
      handleDiscardDraft(id, options.restoreId);
      notify(`Discarded "${target.title.trim() || "Unnamed"}".`);
      return;
    }
    if (releases.length <= 1) {
      notify("Keep at least one drop in Studio Catalog, or click Reset Studio Catalog.");
      return;
    }
    if (target.localVideoKey) {
      void deleteLocalMediaBlob(target.localVideoKey);
    }
    if (target.audio.localAudioKey) {
      void deleteLocalMediaBlob(target.audio.localAudioKey);
    }
    if (DEFAULT_IDS.has(id)) {
      const deleted = readDeletedDefaultIds();
      deleted.add(id);
      writeDeletedDefaultIds(deleted);
    }
    const remaining = releases.filter((r) => r.id !== id);
    setReleases(remaining);
    if (activeReleaseId === id && remaining[0]) {
      setActiveReleaseId(remaining[0].id);
    }
    setPins((prev) => prev.filter((p) => p.releaseId !== id));
    void deleteReleaseInDb(id).then((ok) => {
      if (!ok && isSupabaseConfigured) {
        notify("Could not remove drop from cloud database.");
      }
    });
    notify(`Removed "${target.title.trim() || "Unnamed"}" from Studio Catalog.`);
  };

  const handleDeleteRelease = (
    id: string,
    options?: { isTempBlank?: boolean; restoreId?: string; onConfirmed?: () => void }
  ) => {
    if (!options?.isTempBlank && releases.length <= 1) {
      notify("Keep at least one drop in Studio Catalog, or click Reset Studio Catalog.");
      return;
    }
    const target = releases.find((r) => r.id === id);
    if (!target) return;
    const label = target.title.trim() || "Unnamed";
    const pinCount = pins.filter((p) => p.releaseId === id).length;
    const meta = [
      target.catalogNo.trim(),
      getReleaseSourceTag(target),
      pinCount > 0 ? `${pinCount} review ${pinCount === 1 ? "pin" : "pins"}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    setConfirmState({
      title: `Delete "${label}"?`,
      description:
        "This permanently deletes the drop along with any uploaded media and review pins attached to it. This cannot be undone.",
      meta: meta || undefined,
      confirmLabel: "Delete Drop",
      onConfirm: () => {
        setConfirmState(null);
        performDeleteRelease(id, options);
        options?.onConfirmed?.();
      },
    });
  };

  const handleDiscardDraft = useCallback(
    (id: string, restoreId?: string) => {
      const target = releases.find((r) => r.id === id);
      if (target?.localVideoKey) {
        void deleteLocalMediaBlob(target.localVideoKey);
      }
      if (target?.audio.localAudioKey) {
        void deleteLocalMediaBlob(target.audio.localAudioKey);
      }
      const remaining = releases.filter((r) => r.id !== id);
      const nextList = remaining.length > 0 ? remaining : DEFAULT_RELEASES;
      setReleases(nextList);
      if (activeReleaseId === id) {
        const restoreTarget = restoreId ? nextList.find((r) => r.id === restoreId) : undefined;
        setActiveReleaseId(restoreTarget?.id ?? nextList[0].id);
      }
    },
    [releases, activeReleaseId]
  );

  const emptyDraftCount = useMemo(
    () => releases.filter((r) => isEmptyDraftRelease(r) && !DEFAULT_IDS.has(r.id)).length,
    [releases]
  );

  const performClearEmptyDrafts = () => {
    const candidates = releases.filter((r) => isEmptyDraftRelease(r) && !DEFAULT_IDS.has(r.id));
    if (candidates.length === 0) return;
    const maxRemovable = Math.max(0, releases.length - 1);
    const toRemove = candidates.slice(0, maxRemovable);
    if (toRemove.length === 0) {
      notify("Keep at least one drop in Studio Catalog.");
      return;
    }
    const removeIds = new Set(toRemove.map((r) => r.id));
    toRemove.forEach((rel) => {
      if (rel.localVideoKey) void deleteLocalMediaBlob(rel.localVideoKey);
      if (rel.audio.localAudioKey) void deleteLocalMediaBlob(rel.audio.localAudioKey);
    });
    const remaining = releases.filter((r) => !removeIds.has(r.id));
    setReleases(remaining);
    if (removeIds.has(activeReleaseId) && remaining[0]) {
      setActiveReleaseId(remaining[0].id);
    }
    setPins((prev) => prev.filter((p) => !removeIds.has(p.releaseId)));
    void deleteReleasesInDb([...removeIds]).then((ok) => {
      if (!ok && isSupabaseConfigured) {
        notify("Could not clear empty drafts from cloud database.");
      }
    });
    notify(`Cleared ${toRemove.length} empty ${toRemove.length === 1 ? "draft" : "drafts"}.`);
  };

  const handleClearEmptyDrafts = () => {
    const candidates = releases.filter((r) => isEmptyDraftRelease(r) && !DEFAULT_IDS.has(r.id));
    if (candidates.length === 0) return;
    const maxRemovable = Math.max(0, releases.length - 1);
    const toRemove = candidates.slice(0, maxRemovable);
    if (toRemove.length === 0) {
      notify("Keep at least one drop in Studio Catalog.");
      return;
    }
    setConfirmState({
      title: `Clear ${toRemove.length} empty ${toRemove.length === 1 ? "drop" : "drops"}?`,
      description:
        "Empty Unnamed drafts with no video, audio, YouTube link, or credits will be permanently removed from Studio Catalog.",
      confirmLabel: `Clear ${toRemove.length} Empty`,
      onConfirm: () => {
        setConfirmState(null);
        performClearEmptyDrafts();
      },
    });
  };

  const performResetAllDefaults = () => {
    localStorage.removeItem(STORAGE_RELEASES_KEY);
    localStorage.removeItem(STORAGE_DELETED_DEFAULTS_KEY);
    localStorage.removeItem(STORAGE_PINS_KEY);
    setReleases(DEFAULT_RELEASES);
    setPins(DEFAULT_REVIEW_PINS);
    setActiveReleaseId(DEFAULT_RELEASES[0].id);
    void resetCatalogInDb(DEFAULT_RELEASES, DEFAULT_REVIEW_PINS);
    notify("Restored original Studio Catalog and demo notes.");
  };

  const handleResetAllDefaults = (onConfirmed?: () => void) => {
    setConfirmState({
      title: "Reset Studio Catalog?",
      description:
        "This permanently removes all custom drops and review notes, and restores the original 3 studio demo presets.",
      confirmLabel: "Reset Catalog",
      onConfirm: () => {
        setConfirmState(null);
        performResetAllDefaults();
        onConfirmed?.();
      },
    });
  };

  const createShareUrl = useCallback(
    async (targetMode: "drop" | "review", releaseOverride?: ReleaseItem): Promise<string> => {
      const rel = releaseOverride ?? activeRelease;
      const base = `${window.location.origin}${window.location.pathname}`;
      if (isSupabaseConfigured) {
        await upsertReleaseInDb(rel, DEFAULT_IDS.has(rel.id));
        const shareId = await createSharedSessionInDb(targetMode, rel.id);
        if (shareId) {
          return `${base}?share=${shareId}`;
        }
      }
      const { release: safeRelease } = sanitizeReleaseForShare(rel);
      const token = encodeSharePayload(
        targetMode === "review"
          ? { release: safeRelease, pins: activePins }
          : { release: safeRelease }
      );
      return `${base}#${targetMode}=${token}`;
    },
    [activeRelease, activePins]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (document.querySelector(".info-popover, .release-switcher-menu, .confirm-dialog-card")) {
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else if (pressKitOpen) {
          setPressKitOpen(false);
        } else if (builderOpen) {
          return;
        } else if (inlinePinOpen) {
          setInlinePinOpen(false);
        } else if (openPanels.length > 0) {
          closePanels();
        }
        return;
      }

      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === "j") {
        handleSeek(currentTime - 5);
      } else if (e.key.toLowerCase() === "l") {
        handleSeek(currentTime + 5);
      } else if (e.key.toLowerCase() === "r") {
        setMode((m) => (m === "review" ? "premiere" : "review"));
        showPanel("review");
      } else if (e.key.toLowerCase() === "n") {
        setMode("review");
        setDraftTimestamp(currentTime);
        setInlinePinOpen(true);
        showPanel("cinema");
      } else if (e.key.toLowerCase() === "b") {
        setBuilderOpen((o) => !o);
      } else if (e.key === "?") {
        setShortcutsOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleTogglePlay,
    handleSeek,
    handleSaveRelease,
    activeRelease,
    currentTime,
    showPanel,
    closePanels,
    shortcutsOpen,
    pressKitOpen,
    builderOpen,
    inlinePinOpen,
    openPanels.length,
  ]);

  const panelZ = (name: PanelId) => 41 + panelOrder.indexOf(name);
  const isOpen = (name: PanelId) => openPanels.includes(name);

  return (
    <div className="app-shell">
      <HeroViewport
        releases={releases}
        activeRelease={activeRelease}
        defaultIds={DEFAULT_IDS}
        openPanels={openPanels}
        openPinCount={openPinCount}
        isPlaying={isPlaying}
        currentTime={currentTime}
        engineRef={engineRef}
        onSelectRelease={(id) => setActiveReleaseId(id)}
        onDeleteRelease={handleDeleteRelease}
        onClearEmptyDrafts={handleClearEmptyDrafts}
        onChangeMode={setMode}
        onTogglePlay={handleTogglePlay}
        onOpenCinema={() => {
          setStageView("video");
          togglePanel("cinema");
        }}
        onOpenReview={() => {
          setMode("review");
          togglePanel("review");
        }}
        onShareRelease={async () => {
          const url = await createShareUrl("drop");
          const ok = await copyToClipboard(url);
          if (ok) {
            notify("Copied shareable release link.");
          } else {
            window.history.replaceState(null, "", url);
            notify("Updated address bar URL so you can copy the release link.");
          }
        }}
        onOpenBuilder={() => setBuilderOpen(true)}
        onOpenPressKit={() => setPressKitOpen(true)}
        onNavigateSection={handleNavSection}
        onReturnHome={closePanels}
      />

      <div className="workspace-layer">
        <section
          className={`liquid-glass-overlay workspace-card card-cinema ${
            isOpen("cinema") ? "is-open" : ""
          }`}
          style={{ zIndex: panelZ("cinema") }}
          aria-hidden={!isOpen("cinema")}
          inert={!isOpen("cinema")}
          onPointerDown={() => focusPanel("cinema")}
        >
          <PanelTabs
            current="cinema"
            openPanels={openPanels}
            onOpen={handlePanelTabClick}
            onCloseSelf={() => closePanel("cinema")}
          />
          {rimPulses.cinema > 0 && (
            <span
              key={rimPulses.cinema}
              className="workspace-rim-glow"
              aria-hidden="true"
              onAnimationEnd={() => clearRimGlow("cinema", rimPulses.cinema)}
            />
          )}
          <div className="workspace-card-body">
            <HeroStage
              release={activeRelease}
              mode={mode}
              stageView={stageView}
              onStageViewChange={setStageView}
              forceStoryboard={forceStoryboard}
              onToggleStoryboard={handleToggleStoryboard}
              playbackSource={playbackSource}
              isPlaying={isPlaying}
              currentTime={currentTime}
              seekSignal={seekSignal}
              stemMix={stemMix}
              pins={activePins}
              engineRef={engineRef}
              inlinePinOpen={inlinePinOpen}
              draftTimestamp={draftTimestamp}
              onCloseInlinePin={() => setInlinePinOpen(false)}
              onOpenInlinePinAt={(sec) => {
                setDraftTimestamp(sec);
                setInlinePinOpen(true);
              }}
              onAddPin={handleAddPin}
              onTogglePinStatus={handleTogglePinStatus}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onVideoTime={handleVideoTime}
              onVideoState={handleVideoState}
              onVideoDuration={syncActiveDuration}
              onVideoError={handleVideoError}
              onYouTubeTime={handleYouTubeTime}
              onYouTubeState={handleYouTubeState}
              onYouTubeDuration={syncActiveDuration}
              onToggleStem={handleToggleStem}
              onSoloStem={handleSoloStem}
              onStemVolume={handleStemVolume}
            />
          </div>
        </section>

        <section
          className={`liquid-glass-overlay workspace-card card-review ${
            isOpen("review") ? "is-open" : ""
          }`}
          style={{ zIndex: panelZ("review") }}
          aria-hidden={!isOpen("review")}
          inert={!isOpen("review")}
          onPointerDown={() => focusPanel("review")}
        >
          <PanelTabs
            current="review"
            openPanels={openPanels}
            onOpen={handlePanelTabClick}
            onCloseSelf={() => closePanel("review")}
          />
          {rimPulses.review > 0 && (
            <span
              key={rimPulses.review}
              className="workspace-rim-glow"
              aria-hidden="true"
              onAnimationEnd={() => clearRimGlow("review", rimPulses.review)}
            />
          )}
          <div className="workspace-card-body">
            <ReviewPanel
              release={activeRelease}
              pins={activePins}
              draftTimestamp={draftTimestamp}
              onDraftTimestampChange={setDraftTimestamp}
              onAddPin={handleAddPin}
              onTogglePinStatus={handleTogglePinStatus}
              onDeletePin={handleDeletePin}
              onJumpToTime={handleSeek}
              onExportMarkdown={async () => {
                const md = formatReviewMarkdown(activeRelease, activePins);
                const ok = await copyToClipboard(md);
                if (ok) {
                  notify("Copied Markdown review list to clipboard.");
                } else {
                  downloadTextFile(`${activeRelease.slug}-review-notes.md`, md, "text/markdown");
                  notify("Clipboard unavailable; downloaded review-notes.md instead.");
                }
                return ok;
              }}
              onDownloadMarkdown={() => {
                const md = formatReviewMarkdown(activeRelease, activePins);
                downloadTextFile(`${activeRelease.slug}-review-notes.md`, md, "text/markdown");
                notify(`Saved ${activeRelease.slug}-review-notes.md.`);
              }}
              onCopyReviewLink={async () => {
                const url = await createShareUrl("review");
                const ok = await copyToClipboard(url);
                if (ok) {
                  notify("Copied shareable Team Review link.");
                } else {
                  window.history.replaceState(null, "", url);
                  notify("Updated URL with review session so you can copy from the address bar.");
                }
              }}
            />
          </div>
        </section>

        <section
          className={`liquid-glass-overlay workspace-card card-credits ${
            isOpen("credits") ? "is-open" : ""
          }`}
          style={{ zIndex: panelZ("credits") }}
          aria-hidden={!isOpen("credits")}
          inert={!isOpen("credits")}
          onPointerDown={() => focusPanel("credits")}
        >
          <PanelTabs
            current="credits"
            openPanels={openPanels}
            onOpen={handlePanelTabClick}
            onCloseSelf={() => closePanel("credits")}
          />
          {rimPulses.credits > 0 && (
            <span
              key={rimPulses.credits}
              className="workspace-rim-glow"
              aria-hidden="true"
              onAnimationEnd={() => clearRimGlow("credits", rimPulses.credits)}
            />
          )}
          <div className="workspace-card-body">
            <CreditsAndLinks
              release={activeRelease}
              onCreateShareUrl={createShareUrl}
              onNotify={notify}
            />
          </div>
        </section>

        <section
          className={`liquid-glass-overlay workspace-card card-catalog ${
            isOpen("catalog") ? "is-open" : ""
          }`}
          style={{ zIndex: panelZ("catalog") }}
          aria-hidden={!isOpen("catalog")}
          inert={!isOpen("catalog")}
          onPointerDown={() => focusPanel("catalog")}
        >
          <PanelTabs
            current="catalog"
            openPanels={openPanels}
            onOpen={handlePanelTabClick}
            onCloseSelf={() => closePanel("catalog")}
          />
          {rimPulses.catalog > 0 && (
            <span
              key={rimPulses.catalog}
              className="workspace-rim-glow"
              aria-hidden="true"
              onAnimationEnd={() => clearRimGlow("catalog", rimPulses.catalog)}
            />
          )}
          <div className="workspace-card-body">
            <StudioShelf
              releases={releases}
              activeReleaseId={activeRelease.id}
              defaultIds={DEFAULT_IDS}
              onSelect={(id) => setActiveReleaseId(id)}
              onDelete={handleDeleteRelease}
              onClearEmptyDrafts={handleClearEmptyDrafts}
              onNewDrop={() => setBuilderOpen(true)}
            />
          </div>
        </section>
      </div>

      <DropBuilderDrawer
        open={builderOpen}
        activeRelease={activeRelease}
        isDefaultRelease={DEFAULT_IDS.has(activeRelease.id)}
        canDelete={releases.length > 1}
        emptyDraftCount={emptyDraftCount}
        onLivePreview={upsertReleaseState}
        onSaveRelease={handleSaveRelease}
        onRevertPreview={handleSaveRelease}
        onDeleteRelease={handleDeleteRelease}
        onDiscardDraft={handleDiscardDraft}
        onClearEmptyDrafts={handleClearEmptyDrafts}
        onResetAllDefaults={handleResetAllDefaults}
        onCreateShareUrl={createShareUrl}
        onClose={() => setBuilderOpen(false)}
        onNotify={notify}
      />

      <PressKitModal
        open={pressKitOpen}
        release={activeRelease}
        onClose={() => setPressKitOpen(false)}
        onNotify={notify}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={displayConfirm?.title ?? ""}
        description={displayConfirm?.description ?? ""}
        meta={displayConfirm?.meta}
        confirmLabel={displayConfirm?.confirmLabel}
        onConfirm={() => displayConfirm?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {shortcutsPresence.mounted && (
        <div
          className="modal-center-wrap"
          data-state={shortcutsPresence.state}
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onTransitionEnd={shortcutsPresence.onTransitionEnd}
          onAnimationEnd={shortcutsPresence.onAnimationEnd}
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="liquid-glass-overlay modal-card"
            style={{ width: "min(440px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <h2 className="section-heading" style={{ fontSize: "1.05rem" }}>
                Studio Shortcuts
              </h2>
              <button
                type="button"
                className="liquid-glass-circle icon-circle-sm"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts"
              >
                <X size={15} />
              </button>
            </div>
            <div className="drawer-body" style={{ gap: 10 }}>
              {[
                ["Space", "Play or pause audio stems"],
                ["J / L", "Skip backward or forward 5 seconds"],
                ["R", "Toggle Team Review mode"],
                ["N", "Pin a review note at current time"],
                ["B", "Open or close Drop Builder"],
                ["?", "Show or hide Studio Shortcuts"],
              ].map(([key, desc]) => (
                <div key={key} className="credit-row">
                  <span className="tabular" style={{ fontWeight: 600 }}>
                    {key}
                  </span>
                  <span style={{ color: "var(--fg-soft)", fontSize: "0.88rem" }}>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toastPresence.mounted && (
        <div
          className="toast-pill"
          data-state={toastPresence.state}
          role="status"
          aria-live="polite"
          onTransitionEnd={toastPresence.onTransitionEnd}
          onAnimationEnd={toastPresence.onAnimationEnd}
        >
          {toast ?? renderedToast}
        </div>
      )}
    </div>
  );
}

export default App;
