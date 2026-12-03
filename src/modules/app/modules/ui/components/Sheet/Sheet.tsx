import { useCallback, useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import { useModalLayer } from "../../shared/domain/modal-stack";
import { SheetCloseGuardContext, type SheetCloseGuard } from "./sheet-close-guard";
import { isInFloatingLayer } from "./floating-layer";
import { initialFocusTarget, SHEET_CLOSE_ATTRIBUTE } from "./sheet-focus";

type SheetSize = "sm" | "md" | "lg";

const sizeClasses: Record<SheetSize, string> = {
  sm: "max-w-md",
  md: "max-w-2xl",
  lg: "max-w-4xl",
};

interface Props {
  children: React.ReactNode;
  onClose: () => void;
  size?: SheetSize;
  /** Opt out when the content renders its own header bar containing a SheetCloseButton. */
  hideClose?: boolean;
  /**
   * The dialog's name for screen readers. Without it the sheet is named by the first heading
   * (h1-h3) inside it.
   */
  ariaLabel?: string;
  /** The close button's name for screen readers, in the viewer's language; "Close" otherwise. */
  closeLabel?: string;
}

export function SheetCloseButton({ onClick, label = "Close" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      // Skipped when the sheet picks what to focus first: Enter right after opening must not close it
      {...{ [SHEET_CLOSE_ATTRIBUTE]: "" }}
      className="shrink-0 text-subtle hover:text-secondary-text text-lg w-8 h-8 flex items-center justify-center rounded-full bg-surface hover:bg-surface-hover transition-colors cursor-pointer"
    >
      <span aria-hidden="true">✕</span>
    </button>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const HEADING = "h1, h2, h3";

export default function Sheet({ children, onClose, size = "lg", hideClose, ariaLabel, closeLabel }: Props) {
  const contentRef = useRef<HTMLDivElement>(null);
  // Read while rendering, before a child's autoFocus has moved the focus into the sheet
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  const autoFocusedRef = useRef<HTMLElement | null | undefined>(undefined);
  const headingFallbackId = useId();
  const [headingId, setHeadingId] = useState<string | undefined>(undefined);
  // isTop is stable, unlike the object around it: effects that depend on it are not redone each render
  const { isTop } = useModalLayer();
  // The content may hold the sheet open, e.g. to ask about unsaved changes (useSheetCloseGuard)
  const guardRef = useRef<SheetCloseGuard | null>(null);
  const registerGuard = useCallback((guard: SheetCloseGuard | null) => { guardRef.current = guard; }, []);
  const requestClose = useCallback(() => {
    if (guardRef.current?.()) return;
    onClose();
  }, [onClose]);

  useEffect(() => {
    // A child that took the focus itself (React's autoFocus, which runs before this effect)
    // keeps it. Remembered on the first run: in development the effect runs twice, and the
    // cleanup in between gives the focus back to the opener
    const focused = document.activeElement as HTMLElement | null;
    if (autoFocusedRef.current === undefined) {
      const content = contentRef.current;
      autoFocusedRef.current = content && focused && focused !== content && content.contains(focused) ? focused : null;
    }
    // Waits a frame for content that is laid out or focuses itself late
    const frame = requestAnimationFrame(() => {
      const content = contentRef.current;
      if (!content) return;
      const autoFocused = autoFocusedRef.current;
      if (autoFocused?.isConnected) autoFocused.focus();
      else if (!(content.contains(document.activeElement) && document.activeElement !== content)) {
        (initialFocusTarget(content, FOCUSABLE) ?? content).focus();
      }
    });

    return () => {
      cancelAnimationFrame(frame);
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);

  // Keeps the dialog's name in step with its content, since the heading can arrive after
  // loading, and keeps the focus inside: removing the element that had it (a row deleted, a
  // dropdown closed) would otherwise leave it on the page behind the sheet
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;

    const nameFromHeading = () => {
      if (ariaLabel) return;
      const heading = content.querySelector<HTMLElement>(HEADING);
      if (heading && !heading.id) heading.id = headingFallbackId;
      setHeadingId(heading?.id || undefined);
    };

    let frame = 0;
    const recoverFocus = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const focused = document.activeElement;
        const lost = !focused || focused === document.body;
        if (lost && isTop()) contentRef.current?.focus();
      });
    };

    nameFromHeading();
    const observer = new MutationObserver(() => {
      nameFromHeading();
      recoverFocus();
    });
    observer.observe(content, { childList: true, subtree: true });
    document.addEventListener("focusout", recoverFocus);
    return () => {
      observer.disconnect();
      document.removeEventListener("focusout", recoverFocus);
      cancelAnimationFrame(frame);
    };
  }, [ariaLabel, headingFallbackId, isTop]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // A nested overlay owns the keyboard while it is open.
      if (!isTop()) return;

      if (e.key === "Escape") {
        // A dropdown or menu inside the sheet already used this Escape to close itself
        if (e.defaultPrevented) return;
        requestClose();
        return;
      }

      if (e.key === "Tab" && contentRef.current) {
        // An open dropdown gives the focus back to its button and lets Tab go on from there
        if (isInFloatingLayer(document.activeElement)) return;
        const focusable = Array.from(contentRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (focusable.length === 0) {
          e.preventDefault();
          return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const index = focusable.indexOf(document.activeElement as HTMLElement);

        if (index === -1) {
          // The focus is on the sheet itself (nothing to focus on open, or it was recovered):
          // Tab goes into the content instead of out to the page behind
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [requestClose, isTop]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : headingId}
    >
      {/* Backdrop — only this element closes the sheet */}
      <div className="absolute inset-0 bg-black/40" onClick={requestClose} />

      {/* Content — clicks here don't propagate to backdrop */}
      <div
        ref={contentRef}
        tabIndex={-1}
        className={clsx("relative bg-surface rounded-xl shadow-2xl w-full max-h-[90vh] overflow-auto mx-4 my-4 outline-none", sizeClasses[size])}
      >
        {/* Zero-height so the button adds neither width nor height to the content.
            The offset lives on the button's margin: padding here would grow the box. */}
        {!hideClose && (
          <div className="sticky top-0 h-0 z-20 flex justify-end pr-3">
            <div className="mt-4">
              <SheetCloseButton onClick={requestClose} label={closeLabel} />
            </div>
          </div>
        )}

        <div className="p-6 pt-4">
          <SheetCloseGuardContext.Provider value={registerGuard}>{children}</SheetCloseGuardContext.Provider>
        </div>
      </div>
    </div>
  );
}
