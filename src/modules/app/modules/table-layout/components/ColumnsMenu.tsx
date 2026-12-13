import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import { type MenuPosition, menuPosition } from "@modules/app/modules/ui/components/ActionMenu/menu-position";
import { FLOATING_LAYER_ATTRIBUTE } from "@modules/app/modules/ui/components/Sheet/floating-layer";
import type { LayoutColumn } from "../domain/table-layout";
import type { TableLayoutControls } from "../hooks/useTableLayout";

interface Props<T extends LayoutColumn> {
  layout: TableLayoutControls<T>;
  /** Every column of the table, as useTableLayout got them, with the name to show for each. */
  labelOf: (column: T) => string;
}

/**
 * The table's columns button: shows or hides each column and puts the table back as the app
 * lays it out. Goes in the header's last cell (ColumnsMenuHeader).
 */
export default function ColumnsMenu<T extends LayoutColumn>({ layout, labelOf }: Props<T>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<MenuPosition>({ top: 0, right: 0, maxHeight: 0 });

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    setPos(menuPosition(buttonRef.current.getBoundingClientRect(), panelRef.current?.scrollHeight ?? 0, window.innerHeight));
  }, []);

  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, updatePosition]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const columns = layout.allColumns;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
        aria-label={t("table.columns")}
        title={t("table.columns")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={clsx(
          "w-7 h-7 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer hover:bg-surface hover:text-heading",
          layout.customized ? "text-primary-600" : "text-subtle",
        )}
      >
        {/* Three columns */}
        <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
          <rect x="3" y="4" width="14" height="12" rx="1.5" />
          <path d="M7.7 4v12M12.3 4v12" />
        </svg>
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={t("table.columns")}
          {...{ [FLOATING_LAYER_ATTRIBUTE]: "" }}
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
          className="fixed z-50 w-60 bg-surface border border-border-input rounded-lg shadow-lg p-3 overflow-auto normal-case font-body text-left"
          style={{ top: pos.top, bottom: pos.bottom, left: pos.right, maxHeight: pos.maxHeight || undefined, transform: "translateX(-100%)" }}
        >
          <p className="text-xs font-body-semibold text-heading mb-2">{t("table.showColumns")}</p>
          <div className="flex flex-col gap-1.5">
            {columns.map((column) => (
              <Checkbox
                key={column.key}
                size="xs"
                label={labelOf(column)}
                checked={column.hideable === false || !layout.hidden.has(column.key)}
                disabled={column.hideable === false}
                onChange={() => layout.toggle(column.key)}
              />
            ))}
          </div>
          <p className="text-exs text-muted mt-3 leading-snug">{t("table.columnsHint")}</p>
          <button
            type="button"
            onClick={() => { layout.reset(); close(); }}
            disabled={!layout.customized}
            className="mt-2 text-xs font-body-medium text-primary-600 hover:underline cursor-pointer disabled:text-muted disabled:no-underline disabled:cursor-default"
          >
            {t("table.resetColumns")}
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}

/** The header's last cell, holding the columns button; its rows' matching cell can stay empty. */
export function ColumnsMenuHeader<T extends LayoutColumn>({ className, ...props }: Props<T> & { className?: string }) {
  return (
    // Fixed at the right edge while the columns scroll, and above their resize handles (z-10). With the
    // person's widths it has none of its own: a fixed table would otherwise share what is left over among
    // the columns, so they would not measure what was saved and their borders would jump when dragged
    <th data-layout-filler="" className={clsx("px-1 py-2 text-right sticky right-0 z-20 bg-surface-hover", props.layout.fixed ? "min-w-10" : "w-10", className)}>
      <ColumnsMenu {...props} />
    </th>
  );
}
