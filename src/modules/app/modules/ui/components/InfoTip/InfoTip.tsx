import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";

/** Room kept between the bubble and the window's edge. */
const EDGE = 8;

/** The edges of the nearest box around `el` that cuts off what overflows it sideways, if any. */
function clippingBox(el: HTMLElement): DOMRect | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (getComputedStyle(node).overflowX !== "visible") return node.getBoundingClientRect();
  }
  return null;
}

/**
 * The open state of an info tooltip and what closes it: Escape (used here, so a sheet around it
 * stays open) and a tap or click outside `rootRef`. Opening is up to the caller: hover, focus, tap.
 */
export function useInfoTip() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only this Escape closes the tooltip: the sheet or dialog it sits in skips a prevented one
      e.preventDefault();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    // Capture phase: before the sheet's own listener decides to close itself
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return { open, setOpen, rootRef };
}

interface BubbleProps {
  id: string;
  text: string;
  open: boolean;
  /** The element it is placed against, centred under it (or over it near the bottom of the window) */
  anchorRef: React.RefObject<HTMLElement | null>;
}

/**
 * The bubble itself, role="tooltip". It stays in the page while closed (hidden), so whatever points
 * at it with aria-describedby always has its text.
 */
export function InfoTipBubble({ id, text, open, anchorRef }: BubbleProps) {
  const bubble = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<"bottom" | "top">("bottom");
  // How far the bubble moves sideways from centred, so it stays inside the window
  const [shift, setShift] = useState(0);

  // Measured before it is painted: below unless there is no room, centred unless that runs past an edge
  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !bubble.current) {
      setShift(0);
      return;
    }
    const anchor = anchorRef.current.getBoundingClientRect();
    const width = bubble.current.offsetWidth;
    const height = bubble.current.offsetHeight;
    setPosition(anchor.bottom + height + EDGE > window.innerHeight ? "top" : "bottom");
    // Inside a box that clips what runs past it (a sheet, a scrolling panel) its edges are the limit
    const box = clippingBox(anchorRef.current);
    const minLeft = (box ? Math.max(box.left, 0) : 0) + EDGE;
    const maxRight = (box ? Math.min(box.right, window.innerWidth) : window.innerWidth) - EDGE;
    const left = anchor.left + anchor.width / 2 - width / 2;
    const overRight = left + width - maxRight;
    setShift(overRight > 0 ? -overRight : left < minLeft ? minLeft - left : 0);
  }, [open, text]);

  return (
    <span
      ref={bubble}
      id={id}
      role="tooltip"
      hidden={!open}
      style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
      className={clsx(
        "absolute z-50 left-1/2 px-3 py-2 rounded text-xs font-normal text-on-primary bg-gray-800 dark:bg-gray-700 shadow-lg w-max max-w-[min(20rem,calc(100vw-16px))] text-left leading-relaxed whitespace-normal pointer-events-none",
        position === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5",
      )}
    >
      {text}
    </span>
  );
}

/** The "i" mark, drawn in the colour of the text around it. */
export function InfoTipIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 11v5.5" />
      <path d="M12 7.6v.01" />
    </svg>
  );
}

interface Props {
  /** What the tooltip says */
  text: string;
  /** The button's name for screen readers, e.g. "About this step: Inbound" */
  label: string;
  className?: string;
}

/**
 * An (i) button with a short explanation: it opens on hover, on keyboard focus and on tap, and
 * closes on Escape, when the focus leaves it, or on a tap elsewhere. The text is linked to the
 * button with aria-describedby, so screen readers read it with the button.
 */
export default function InfoTip({ text, label, className }: Props) {
  const id = useId();
  const { open, setOpen, rootRef } = useInfoTip();
  const anchor = useRef<HTMLButtonElement>(null);

  return (
    <span ref={(el) => { rootRef.current = el; }} className={clsx("relative inline-flex items-center", className)}>
      <button
        ref={anchor}
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        // A tap opens it (a touch has no hover); a tap elsewhere, Escape or leaving it closes it
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-muted hover:text-body cursor-help outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <InfoTipIcon />
      </button>
      <InfoTipBubble id={id} text={text} open={open} anchorRef={anchor} />
    </span>
  );
}
