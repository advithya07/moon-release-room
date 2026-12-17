import type { ReactNode } from "react";
import { usePresence } from "../hooks/usePresence";

interface SmoothCollapseProps {
  open: boolean;
  exitMs?: number;
  className?: string;
  children: ReactNode;
}

/**
 * Unfolds and collapses dynamic studio sections (cinema frame, inline pin
 * popovers, AI provenance, builder accordions) with interruptible
 * grid-row + opacity + vertical glide CSS transitions.
 */
export function SmoothCollapse({
  open,
  exitMs = 220,
  className = "",
  children,
}: SmoothCollapseProps) {
  const { mounted, state, onTransitionEnd, onAnimationEnd } = usePresence(open, exitMs);

  if (!mounted) return null;

  return (
    <div
      className={`collapse-shell ${className}`.trim()}
      data-state={state}
      onTransitionEnd={onTransitionEnd}
      onAnimationEnd={onAnimationEnd}
    >
      <div className="collapse-inner">
        <div className="collapse-body">{children}</div>
      </div>
    </div>
  );
}
