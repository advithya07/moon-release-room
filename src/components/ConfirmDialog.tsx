import { useEffect, useId, useRef } from "react";
import { Trash2, X } from "lucide-react";
import { usePresence } from "../hooks/usePresence";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  meta?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  meta,
  confirmLabel = "Delete Drop",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { mounted, state, onTransitionEnd, onAnimationEnd } = usePresence(open, 240);
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      cancelRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onCancel();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, onCancel]);

  if (!mounted) return null;

  return (
    <div
      className="modal-center-wrap confirm-dialog-wrap"
      data-state={state}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onTransitionEnd={onTransitionEnd}
      onAnimationEnd={onAnimationEnd}
      onClick={onCancel}
    >
      <div
        className="liquid-glass-overlay modal-card confirm-dialog-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-dialog-head">
          <div className="confirm-dialog-title-row">
            <span className="liquid-glass-circle confirm-dialog-icon" aria-hidden="true">
              <Trash2 size={15} />
            </span>
            <h2 id={titleId} className="section-heading confirm-dialog-title">
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="liquid-glass-circle icon-circle-sm"
            onClick={onCancel}
            aria-label="Cancel deletion"
          >
            <X size={15} />
          </button>
        </div>

        <div className="confirm-dialog-body">
          <p id={descId} className="confirm-dialog-desc">
            {description}
          </p>
          {meta && <div className="confirm-dialog-meta tabular">{meta}</div>}
        </div>

        <div className="confirm-dialog-actions">
          <button
            ref={cancelRef}
            type="button"
            className="liquid-glass btn-glass-pill"
            onClick={onCancel}
          >
            <span>{cancelLabel}</span>
          </button>
          <button type="button" className="btn-white-pill" onClick={onConfirm}>
            <Trash2 size={14} aria-hidden="true" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
