import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { DragEndEvent } from "@dnd-kit/core";
import useUser from "@modules/user/hooks/useUser";
import {
  AUTO_FIT_MAX_WIDTH, arrangeColumns, columnWidth, hasFixedWidths, isCustomized, moveColumn, resizeColumn, toggleColumn, visibleColumns,
  type LayoutColumn,
} from "../domain/table-layout";
import { tableLayoutStore } from "../domain/table-layout-store";

/** What a column header needs to move and resize with the person's layout. */
export interface LayoutHeaderProps {
  reorderId: string;
  width?: number;
  onResizeStart: (cell: HTMLTableCellElement) => void;
  onResize: (width: number) => void;
  /** Fits the column to its widest content, as a double click on its border does. */
  onAutoFit: (cell: HTMLTableCellElement) => void;
}

/**
 * One table arranged the way the signed-in person left it: the order of its columns, the widths
 * they dragged and the columns they hid, saved for them on the server and shared by all tables.
 * `tableKey` names the table ("tickets", "workspace.members"…); `columns` are all it can show.
 */
export default function useTableLayout<T extends LayoutColumn>(tableKey: string, columns: T[]) {
  const { user } = useUser();
  const userId = user?.id ?? null;
  useEffect(() => tableLayoutStore.load(userId), [userId]);

  const layout = useSyncExternalStore(tableLayoutStore.subscribe, () => tableLayoutStore.get(tableKey));
  const arranged = useMemo(() => arrangeColumns(columns, layout), [columns, layout]);
  const visible = useMemo(() => visibleColumns(columns, layout), [columns, layout]);
  const visibleKeys = visible.map((c) => c.key);
  const fixed = hasFixedWidths(layout, visibleKeys);

  // Widths of the cells that are not the table's columns (a checkbox, the actions), so a fixed table keeps room for them
  const tableRef = useRef<HTMLTableElement>(null);
  const [extraWidth, setExtraWidth] = useState(0);
  useLayoutEffect(() => {
    const row = tableRef.current?.tHead?.rows[0];
    if (!row) return;
    let extra = 0;
    // The columns button's cell takes what is left over, so it counts as its own narrow width
    for (const cell of Array.from(row.cells)) if (!cell.dataset.colKey) extra += cell.dataset.layoutFiller !== undefined ? FILLER_WIDTH : cell.offsetWidth;
    if (extra !== extraWidth) setExtraWidth(extra);
  });

  const measured = useRef<Record<string, number>>({});
  const update = (change: (current: typeof layout) => typeof layout) => tableLayoutStore.set(tableKey, change(tableLayoutStore.get(tableKey)));

  const headerProps = (key: string): LayoutHeaderProps => ({
    reorderId: key,
    width: fixed ? columnWidth(layout, key) : undefined,
    onResizeStart: (cell) => {
      measured.current = measureColumns(cell);
    },
    onResize: (width) => update((current) => resizeColumn(current, key, width, measured.current)),
    onAutoFit: (cell) => {
      const natural = naturalWidth(cell, key);
      if (natural !== null) update((current) => resizeColumn(current, key, Math.min(natural, AUTO_FIT_MAX_WIDTH), measureColumns(cell)));
    },
  });

  const onDragEnd = useCallback(({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    update((current) => moveColumn(current, arrangeColumns(columns, current).map((c) => c.key), String(active.id), String(over.id)));
  }, [columns, tableKey]);

  const tableWidth = visibleKeys.reduce((sum, key) => sum + columnWidth(layout, key), 0) + extraWidth;
  const tableStyle: CSSProperties | undefined = fixed ? { tableLayout: "fixed", width: tableWidth, minWidth: "100%" } : undefined;

  return {
    /** The columns to draw, in the person's order, without the hidden ones. */
    columns: visible,
    /** Every column in the person's order, hidden ones included (for the columns menu). */
    allColumns: arranged,
    hidden: new Set(layout.hidden),
    sortableIds: visibleKeys,
    headerProps,
    onDragEnd,
    tableRef,
    tableStyle,
    /** Whether the columns have the person's widths: the columns button's cell then takes the space left over. */
    fixed,
    /**
     * Cut what does not fit in a fixed column instead of letting it spill into the next one. Each row's
     * last cell (its actions) takes the space left over, like the header's: its content goes to the right.
     */
    tableClassName: fixed ? "[&_td]:overflow-hidden [&_td]:text-ellipsis [&_th]:overflow-hidden [&>tbody>tr>td:last-child]:text-right" : undefined,
    toggle: (key: string) => update((current) => toggleColumn(current, key)),
    reset: () => tableLayoutStore.reset(tableKey),
    customized: isCustomized(layout),
  };
}

/** The columns button's cell when the table is no wider than it needs: 2.5rem, as it is drawn otherwise. */
const FILLER_WIDTH = 40;

export type TableLayoutControls<T extends LayoutColumn = LayoutColumn> = ReturnType<typeof useTableLayout<T>>;

/** Every column's width on screen now: the first resize fixes them all where they are. */
function measureColumns(cell: HTMLTableCellElement): Record<string, number> {
  const widths: Record<string, number> = {};
  for (const th of Array.from(cell.parentElement?.children ?? []) as HTMLElement[]) {
    if (th.dataset.colKey) widths[th.dataset.colKey] = th.getBoundingClientRect().width;
  }
  return widths;
}

/**
 * The width the column would take for its widest content: a hidden copy of the table, laid out
 * on its own without the widths, is measured and thrown away.
 */
function naturalWidth(cell: HTMLTableCellElement, key: string): number | null {
  const table = cell.closest("table");
  if (!table) return null;
  const copy = table.cloneNode(true) as HTMLTableElement;
  copy.removeAttribute("class");
  copy.className = "w-auto";
  copy.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;left:-100000px;top:0;table-layout:auto;width:auto;min-width:0";
  for (const th of Array.from(copy.querySelectorAll("th"))) th.style.width = "";
  (table.parentElement ?? document.body).appendChild(copy);
  const width = copy.querySelector<HTMLElement>(`th[data-col-key="${CSS.escape(key)}"]`)?.getBoundingClientRect().width ?? null;
  copy.remove();
  return width;
}
