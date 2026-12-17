import { useCallback, useEffect, useRef, useState } from "react";

export type PresenceState = "entering" | "open" | "exiting";

/**
 * Keeps conditionally rendered overlays and collapsible regions mounted
 * through pure CSS enter/exit transitions so rapid toggling retargets
 * smoothly from the current computed frame without keyframe snaps.
 */
export function usePresence(open: boolean, exitDurationMs = 240) {
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<PresenceState>(open ? "entering" : "exiting");
  const mountedRef = useRef(open);
  const timerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearTimers();

    if (open) {
      const alreadyMounted = mountedRef.current;
      mountedRef.current = true;
      setMounted(true);

      if (alreadyMounted) {
        // Re-opening mid-exit: retarget directly to "open" from current position.
        setState("open");
        return;
      }

      setState("entering");
      // Promote to "open" on the next paint frame, with a 32ms fallback if rAF is throttled.
      const promote = () => {
        clearTimers();
        setState("open");
      };
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (openTimerRef.current !== null) {
          window.clearTimeout(openTimerRef.current);
          openTimerRef.current = null;
        }
        setState("open");
      });
      openTimerRef.current = window.setTimeout(promote, 32);
      return clearTimers;
    }

    if (!mountedRef.current) return;

    setState("exiting");
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    timerRef.current = window.setTimeout(() => {
      mountedRef.current = false;
      setMounted(false);
    }, reduce ? 160 : exitDurationMs + 120);

    return clearTimers;
  }, [open, exitDurationMs, clearTimers]);

  const finishExit = useCallback(() => {
    if (open) return;
    clearTimers();
    mountedRef.current = false;
    setMounted(false);
  }, [open, clearTimers]);

  const onTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLElement>) => {
      if (open || e.target !== e.currentTarget) return;
      if (
        e.propertyName === "transform" ||
        e.propertyName === "opacity" ||
        e.propertyName === "grid-template-rows"
      ) {
        finishExit();
      }
    },
    [open, finishExit]
  );

  const onAnimationEnd = useCallback(
    (e: React.AnimationEvent<HTMLElement>) => {
      if (open || e.target !== e.currentTarget) return;
      finishExit();
    },
    [open, finishExit]
  );

  return { mounted, state, onTransitionEnd, onAnimationEnd };
}
