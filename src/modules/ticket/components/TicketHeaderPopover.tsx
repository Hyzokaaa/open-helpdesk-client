import { ReactNode, useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import { isInFloatingLayer } from "@modules/app/modules/ui/components/Sheet/floating-layer";

interface Props {
  /** What the button says. */
  label: ReactNode;
  /** Its small icon, before the text. */
  icon: ReactNode;
  /** Something is off: the button stands out. */
  highlighted: boolean;
  /** The panel's title, which also names the dialog. */
  title: ReactNode;
  children: ReactNode;
  /** Marks the control for tests and screenshots. */
  marker?: string;
}

/**
 * A small button under the ticket's title that opens a panel about what the ticket sends (its
 * customer emails, its agents' notices). Escape or a click outside closes it (not one in a dropdown of the panel, drawn outside it); Escape gives the
 * focus back to the button, and opening it puts the focus on the panel's first control.
 */
export default function TicketHeaderPopover({ label, icon, highlighted, title, children, marker }: Props) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      // A dropdown of the panel is drawn outside it (a portal): choosing in it is still inside
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target) || isInFloatingLayer(target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    panelRef.current?.querySelector<HTMLElement>("button:not([disabled]), [role=switch]")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className="relative inline-block" data-header-popover={marker} data-open={open || undefined}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-body-semibold border cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary",
          highlighted
            ? "bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800"
            : "bg-surface text-muted border-border-card hover:text-body",
        )}
      >
        {icon}
        {label}
        <span aria-hidden="true" className="text-xs">▾</span>
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          className="absolute left-0 top-full mt-1 z-30 w-[min(20rem,calc(100vw-2rem))] max-h-[calc(100vh-12rem)] overflow-y-auto rounded-lg border border-border-card bg-surface shadow-xl p-3 text-left"
        >
          <p id={titleId} className="text-sm font-body-semibold text-heading">{title}</p>
          {children}
        </div>
      )}
    </div>
  );
}
