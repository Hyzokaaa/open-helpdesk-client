import { useState, useRef, useEffect, useLayoutEffect } from "react";

interface Props {
  text: string;
  children?: React.ReactNode;
  /** Extra classes for the wrapper, e.g. to take a whole row. */
  className?: string;
}

/** Room kept between the bubble and the window's edge. */
const EDGE = 8;

export default function Tooltip({ text, children, className }: Props) {
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState<"bottom" | "top">("bottom");
  // How far the bubble moves sideways from centred, so it stays inside the window
  const [shift, setShift] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (visible && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setPosition(rect.bottom + 80 > window.innerHeight ? "top" : "bottom");
    }
  }, [visible]);

  // Measured before it is painted: centred over the element unless that runs past an edge
  useLayoutEffect(() => {
    if (!visible || !ref.current || !bubble.current) {
      setShift(0);
      return;
    }
    const anchor = ref.current.getBoundingClientRect();
    const width = bubble.current.offsetWidth;
    const left = anchor.left + anchor.width / 2 - width / 2;
    const overRight = left + width - (window.innerWidth - EDGE);
    setShift(overRight > 0 ? -overRight : left < EDGE ? EDGE - left : 0);
  }, [visible, text]);

  return (
    <span
      ref={ref}
      className={`relative inline-flex items-center${className ? ` ${className}` : ""}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      {children ?? (
        <span className="w-4 h-4 rounded-full border border-subtle text-subtle text-[10px] flex items-center justify-center cursor-help select-none">
          ?
        </span>
      )}
      {visible && (
        <span
          ref={bubble}
          style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
          className={`absolute z-50 left-1/2 px-3 py-2 rounded text-xs text-on-primary bg-gray-800 dark:bg-gray-700 shadow-lg w-max max-w-[min(24rem,calc(100vw-16px))] text-center leading-relaxed pointer-events-none ${
            position === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5"
          }`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
