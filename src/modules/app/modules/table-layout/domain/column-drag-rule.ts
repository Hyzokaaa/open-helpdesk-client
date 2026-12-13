interface ColumnDrag {
  /** The table's own id (its `data-layout-id`), so the rule reaches no other table. */
  tableId: string;
  /** The column's position in the row, counting cells before the columns (a checkbox): 0 for the first. */
  index: number;
  /** The header's CSS transform and transition while a column is dragged. */
  transform: string;
  transition?: string;
  /** Whether this is the column being dragged, drawn above the others it passes. */
  dragging: boolean;
}

/**
 * The CSS that moves a column's body cells with its header while a column is dragged, so the
 * whole column travels and the others make way. Cells spanning the row (an empty message) stay.
 */
export function columnDragRule({ tableId, index, transform, transition, dragging }: ColumnDrag): string {
  const declarations = [
    `transform: ${transform}`,
    transition ? `transition: ${transition}` : null,
    "position: relative",
    `z-index: ${dragging ? 2 : 1}`,
    dragging ? "background-color: var(--color-surface-hover)" : null,
    dragging ? "box-shadow: -1px 0 0 var(--color-border-card), 1px 0 0 var(--color-border-card)" : null,
  ].filter(Boolean);
  return `table[data-layout-id="${tableId}"] > tbody > tr > td:nth-child(${index + 1}):not([colspan]) { ${declarations.join("; ")}; }`;
}
