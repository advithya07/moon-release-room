import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

interface InfoTipProps {
  label: string;
  text: string;
}

const OPEN_EVENT = "tmd-infotip-open";

export function InfoTip({ label, text }: InfoTipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; placement: "top" | "bottom" }>({
    top: 0,
    left: 12,
    placement: "top",
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
  }, []);

  const openTip = useCallback(() => {
    clearTimers();
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    setOpen(true);
  }, [clearTimers, id]);

  const scheduleClose = useCallback(() => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 140);
  }, [clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    const onOtherOpen = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== id) setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, onOtherOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOtherOpen);
  }, [id]);

  const updatePosition = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = Math.min(268, window.innerWidth - 24);
    const popHeight = popRef.current?.offsetHeight ?? 88;
    const margin = 12;

    const showAbove = rect.top > popHeight + 18;
    const placement: "top" | "bottom" = showAbove ? "top" : "bottom";
    const top = showAbove ? rect.top - popHeight - 8 : rect.bottom + 8;

    const centeredLeft = rect.left + rect.width / 2 - popWidth / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - popWidth - margin, centeredLeft));

    setPos({ top, left, placement });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
        btnRef.current?.focus();
      }
    };

    const onScrollOrResize = () => setOpen(false);

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open]);

  const canHover = () =>
    typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`info-tip-btn ${open ? "is-open" : ""}`}
        aria-label={`What is ${label}?`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) {
            clearTimers();
            setOpen(false);
          } else {
            openTip();
          }
        }}
        onMouseEnter={() => {
          if (!canHover()) return;
          clearTimers();
          hoverOpenTimerRef.current = window.setTimeout(openTip, 90);
        }}
        onMouseLeave={() => {
          if (!canHover()) return;
          scheduleClose();
        }}
      >
        <Info size={12} strokeWidth={2.1} aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            id={id}
            role="tooltip"
            data-placement={pos.placement}
            className="liquid-glass-overlay info-popover"
            style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
            onMouseEnter={clearTimers}
            onMouseLeave={() => {
              if (canHover()) scheduleClose();
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="info-popover-title">{label}</div>
            <p className="info-popover-body">{text}</p>
          </div>,
          document.body
        )}
    </>
  );
}
