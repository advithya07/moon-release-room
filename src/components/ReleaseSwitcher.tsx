import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Disc3, Plus, Trash2 } from "lucide-react";
import type { ReleaseItem } from "../types/release";
import { getReleaseSourceTag, isEmptyDraftRelease } from "../utils/shareState";

interface ReleaseSwitcherProps {
  releases: ReleaseItem[];
  activeReleaseId: string;
  defaultIds?: Set<string>;
  onSelectRelease: (id: string) => void;
  onDeleteRelease: (id: string) => void;
  onClearEmptyDrafts?: () => void;
  onOpenBuilder?: () => void;
  ariaLabel?: string;
}

export function ReleaseSwitcher({
  releases,
  activeReleaseId,
  defaultIds,
  onSelectRelease,
  onDeleteRelease,
  onClearEmptyDrafts,
  onOpenBuilder,
  ariaLabel = "Switch studio release",
}: ReleaseSwitcherProps) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 64,
    left: 12,
    width: 310,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeRelease = releases.find((r) => r.id === activeReleaseId) ?? releases[0];
  const activeTitle = activeRelease?.title.trim() || "Unnamed";
  const canDelete = releases.length > 1;
  const emptyDraftCount = releases.filter(
    (r) => isEmptyDraftRelease(r) && !(defaultIds?.has(r.id) ?? false)
  ).length;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const margin = 12;
    const menuWidth = Math.min(340, window.innerWidth - margin * 2);
    const preferredLeft =
      window.innerWidth <= 760
        ? (window.innerWidth - menuWidth) / 2
        : rect.right - menuWidth;
    const left = Math.max(margin, Math.min(window.innerWidth - menuWidth - margin, preferredLeft));
    const top = Math.min(window.innerHeight - 160, rect.bottom + 8);
    setPos({ top, left, width: menuWidth });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, releases.length, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onResize = () => updatePosition();

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`liquid-glass nav-select-pill release-switcher-trigger ${open ? "is-open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Disc3 size={13} className="release-switcher-disc" aria-hidden="true" />
        <span className="release-switcher-label">{activeTitle}</span>
        <ChevronDown
          size={13}
          className={`release-switcher-caret ${open ? "is-open" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            className="liquid-glass-overlay release-switcher-menu"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: pos.width,
              zIndex: 95,
            }}
            role="dialog"
            aria-label="Studio drops list"
          >
            <div className="release-switcher-head">
              <span className="release-switcher-count tabular">
                {releases.length} {releases.length === 1 ? "Drop" : "Drops"}
              </span>
              {emptyDraftCount > 0 && onClearEmptyDrafts && releases.length > emptyDraftCount && (
                <button
                  type="button"
                  className="release-switcher-clear-btn"
                  onClick={() => {
                    setOpen(false);
                    onClearEmptyDrafts();
                  }}
                >
                  Clear {emptyDraftCount} Empty
                </button>
              )}
            </div>

            <div className="release-switcher-list" role="listbox" aria-label="Select studio drop">
              {releases.map((rel) => {
                const isCurrent = rel.id === activeReleaseId;
                const title = rel.title.trim() || "Unnamed";
                const meta = [rel.catalogNo.trim(), getReleaseSourceTag(rel)]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <div
                    key={rel.id}
                    className={`release-switcher-row ${isCurrent ? "is-current" : ""}`}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={isCurrent}
                      className="release-switcher-option"
                      onClick={() => {
                        onSelectRelease(rel.id);
                        setOpen(false);
                      }}
                    >
                      <span className="release-switcher-check" aria-hidden="true">
                        {isCurrent && <Check size={12} />}
                      </span>
                      <span className="release-switcher-text">
                        <span className="release-switcher-name">{title}</span>
                        {meta && <span className="release-switcher-meta tabular">{meta}</span>}
                      </span>
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        className="release-switcher-delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen(false);
                          onDeleteRelease(rel.id);
                        }}
                        aria-label={`Remove ${title}`}
                        title={`Remove ${title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {onOpenBuilder && (
              <div className="release-switcher-foot">
                <button
                  type="button"
                  className="release-switcher-new-btn"
                  onClick={() => {
                    setOpen(false);
                    onOpenBuilder();
                  }}
                >
                  <Plus size={13} />
                  <span>Open Drop Builder</span>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
