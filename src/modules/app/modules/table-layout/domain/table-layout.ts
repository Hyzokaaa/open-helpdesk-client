import type { TranslationKey } from "@modules/app/i18n/translations";

/** How one person arranged one table: column order, the widths they dragged and the columns they hid. */
export interface TableLayout {
  order: string[];
  widths: Record<string, number>;
  hidden: string[];
}

export const EMPTY_TABLE_LAYOUT: TableLayout = { order: [], widths: {}, hidden: [] };

export const MIN_COLUMN_WIDTH = 48;
export const MAX_COLUMN_WIDTH = 2000;
/** For a column without a width of its own in a table whose widths are fixed (shown again, or new). */
export const FALLBACK_COLUMN_WIDTH = 160;
/** Fitting a column to its content stops here, so one long subject does not push the rest away. */
export const AUTO_FIT_MAX_WIDTH = 640;

export interface LayoutColumn {
  key: string;
  /** False for a column the table cannot do without (the ticket's subject): never offered to hide. */
  hideable?: boolean;
}

/** A column as most tables describe it: its name to translate, and classes for its header and cells. */
export interface TableColumn extends LayoutColumn {
  labelKey: TranslationKey;
  /** On the header and on every cell of the column (e.g. "hidden md:table-cell"). */
  className?: string;
}

export function clampWidth(width: number): number {
  return Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width)));
}

/**
 * The table's columns in the person's order. Columns they never placed (new in the app, or
 * shown only sometimes) keep their place after the column that comes before them in the app.
 */
export function arrangeColumns<T extends LayoutColumn>(columns: T[], layout: TableLayout): T[] {
  const known = new Set(columns.map((c) => c.key));
  const placed = layout.order.filter((key) => known.has(key));
  if (placed.length === 0) return columns;
  const result = [...placed];
  columns.forEach((column, index) => {
    if (result.includes(column.key)) return;
    const before = index === 0 ? null : columns[index - 1].key;
    const at = before === null ? 0 : result.indexOf(before) + 1;
    result.splice(at, 0, column.key);
  });
  const byKey = new Map(columns.map((c) => [c.key, c]));
  return result.map((key) => byKey.get(key)!);
}

/** The arranged columns minus the hidden ones; one that cannot be hidden always shows, and never none at all. */
export function visibleColumns<T extends LayoutColumn>(columns: T[], layout: TableLayout): T[] {
  const hidden = new Set(layout.hidden);
  const arranged = arrangeColumns(columns, layout);
  const shown = arranged.filter((c) => c.hideable === false || !hidden.has(c.key));
  return shown.length > 0 ? shown : arranged.slice(0, 1);
}

/** Moves a column next to another, as dragging its header does. */
export function moveColumn(layout: TableLayout, columnKeys: string[], from: string, to: string): TableLayout {
  const order = [...columnKeys];
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  if (a === -1 || b === -1 || a === b) return layout;
  order.splice(b, 0, ...order.splice(a, 1));
  return { ...layout, order };
}

/**
 * Sets one column's width. The first width fixes every visible column at the width it has on
 * screen (`measured`), so dragging one border never makes the others jump.
 */
export function resizeColumn(layout: TableLayout, key: string, width: number, measured: Record<string, number> = {}): TableLayout {
  const widths: Record<string, number> = { ...layout.widths };
  if (Object.keys(widths).length === 0) {
    for (const [k, w] of Object.entries(measured)) widths[k] = clampWidth(w);
  }
  widths[key] = clampWidth(width);
  return { ...layout, widths };
}

export function toggleColumn(layout: TableLayout, key: string): TableLayout {
  const hidden = layout.hidden.includes(key) ? layout.hidden.filter((k) => k !== key) : [...layout.hidden, key];
  return { ...layout, hidden };
}

/** Whether the visible columns have widths the person chose, so the table keeps them fixed. */
export function hasFixedWidths(layout: TableLayout, visibleKeys: string[]): boolean {
  return visibleKeys.some((key) => layout.widths[key] !== undefined);
}

/** The width of a column in a fixed table: its own, or the fallback for one shown again or new. */
export function columnWidth(layout: TableLayout, key: string): number {
  return layout.widths[key] ?? FALLBACK_COLUMN_WIDTH;
}

export function isCustomized(layout: TableLayout): boolean {
  return layout.order.length > 0 || layout.hidden.length > 0 || Object.keys(layout.widths).length > 0;
}
