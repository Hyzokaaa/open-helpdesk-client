import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";

interface Props {
  text: string;
  children?: React.ReactNode;
  /** Extra classes for the wrapper, e.g. to take a whole row. */
  className?: string;
}

/** Room kept between the bubble and the window's edge. */
const EDGE = 8;
/** Gap between the element and the bubble. */
const GAP = 6;

interface Placement {
  top: number;
  left: number;
  above: boolean;
}

/**
 * A short explanation shown on hover or focus. The bubble is drawn over the page (a portal with a
 * fixed position), never inside the element's container: a table or panel that scrolls would
 * otherwise clip it, or grow scrollbars around it.
 */
export default function Tooltip({ text, children, className }: Props) {
  const [visible, setVisible] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);

  // Measured before it is painted: below the element, or above when there is no room, centred over it
  // unless that runs past an edge of the window
  useLayoutEffect(() => {
    if (!visible || !ref.current || !bubble.current) {
      setPlacement(null);
      return;
    }
    const anchor = ref.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = bubble.current;
    const above = anchor.bottom + GAP + height > window.innerHeight - EDGE && anchor.top - GAP - height >= EDGE;
    const centred = anchor.left + anchor.width / 2 - width / 2;
    const left = Math.max(EDGE, Math.min(centred, window.innerWidth - EDGE - width));
    setPlacement({ top: above ? anchor.top - GAP - height : anchor.bottom + GAP, left, above });
  }, [visible, text]);

  // A fixed bubble would stay behind while the page moves: it goes, and comes back on the next hover
  useEffect(() => {
    if (!visible) return;
    const hide = () => setVisible(false);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [visible]);

  return (
    <span
      ref={ref}
      className={`relative inline-flex items-center${className ? ` ${className}` : ""}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children ?? (
        <span className="w-4 h-4 rounded-full border border-subtle text-subtle text-[10px] flex items-center justify-center cursor-help select-none">
          ?
        </span>
      )}
      {visible &&
        createPortal(
          <span
            ref={bubble}
            role="tooltip"
            style={{ position: "fixed", top: placement?.top ?? 0, left: placement?.left ?? 0, visibility: placement ? "visible" : "hidden" }}
            className="z-[60] px-3 py-2 rounded text-xs text-on-primary bg-gray-800 dark:bg-gray-700 shadow-lg w-max max-w-[min(24rem,calc(100vw-16px))] text-center leading-relaxed pointer-events-none"
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}
