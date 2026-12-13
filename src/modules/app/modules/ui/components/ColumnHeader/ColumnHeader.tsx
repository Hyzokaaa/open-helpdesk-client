import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { useCallback, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { ListSort } from "@modules/app/domain/core/list-query";
import type { LayoutHeaderProps } from "@modules/app/modules/table-layout/hooks/useTableLayout";
import useTranslation from "@modules/app/i18n/useTranslation";
import useColumnDragMirror from "@modules/app/modules/table-layout/hooks/useColumnDragMirror";

interface Props<F extends string> {
  children: ReactNode;
  /** The column's sort field; with onSort, the whole header sorts by it and clicking again turns the order around. */
  field?: F;
  sort?: ListSort<F> | null;
  onSort?: (field: F) => void;
  align?: "left" | "right";
  className?: string;
  /** From useTableLayout: the column moves, and its right border drags to resize it (double click: fit to its content). */
  layout?: LayoutHeaderProps;
}

/** The header of a table column, the same in every table: sorts, and moves when the table lets columns move. */
export default function ColumnHeader<F extends string>(props: Props<F>) {
  return props.layout ? <MovableHeader {...props} reorderId={props.layout.reorderId} /> : <HeaderCell {...props} />;
}

/** Inside LayoutHeaderRow's SortableContext: shown with a grip to drag the column elsewhere. */
function MovableHeader<F extends string>(props: Props<F> & { reorderId: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.reorderId });
  const header = useRef<HTMLTableCellElement | null>(null);
  const cellRef = useCallback((node: HTMLElement | null) => { setNodeRef(node); header.current = node as HTMLTableCellElement | null; }, [setNodeRef]);
  const translate = CSS.Translate.toString(transform);
  // The cells below travel with the header, so the whole column moves while dragged
  useColumnDragMirror(header, translate, transition, isDragging);
  const grip = (
    // Outside the sort button, so dragging a column never sorts it
    <span className="hidden lg:inline text-subtle hover:text-muted cursor-grab active:cursor-grabbing" {...attributes} {...listeners}>
      ⠿
    </span>
  );
  return (
    <HeaderCell
      {...props}
      className={clsx(props.className, isDragging && "z-20 bg-surface-hover shadow-[-1px_0_0_var(--color-border-card),1px_0_0_var(--color-border-card)]")}
      cellRef={cellRef}
      style={{ transform: translate, transition }}
      grip={grip}
    />
  );
}

/** The right border of a header: dragging it sets the column's width; a double click fits it to its content. */
function ResizeHandle({ layout }: { layout: LayoutHeaderProps }) {
  const { t } = useTranslation();
  const start = useRef<{ x: number; width: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent<HTMLSpanElement>) => {
    const cell = e.currentTarget.closest("th");
    if (!cell || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    layout.onResizeStart(cell);
    start.current = { x: e.clientX, width: cell.getBoundingClientRect().width };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (!start.current) return;
    layout.onResize(start.current.width + e.clientX - start.current.x);
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLSpanElement>) => {
    start.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      title={t("table.resizeColumn")}
      // Never sorts the column or starts moving it
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        const cell = e.currentTarget.closest("th");
        if (cell) layout.onAutoFit(cell);
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="hidden lg:block absolute top-0 right-0 h-full w-2 cursor-col-resize touch-none z-10 after:absolute after:right-0 after:top-1/4 after:h-1/2 after:w-px after:bg-border-card hover:after:bg-primary-500 hover:after:w-0.5"
    />
  );
}

function HeaderCell<F extends string>({ children, field, sort, onSort, align = "left", className, cellRef, style, grip, layout }: Props<F> & {
  cellRef?: (node: HTMLElement | null) => void;
  style?: CSSProperties;
  grip?: ReactNode;
}) {
  const sortable = field !== undefined && !!onSort;
  const order = sortable && sort?.by === field ? sort.order : null;
  return (
    <th
      ref={cellRef}
      style={layout?.width !== undefined ? { ...style, width: layout.width } : style}
      data-col-key={layout?.reorderId}
      scope="col"
      aria-sort={sortable ? (order === "asc" ? "ascending" : order === "desc" ? "descending" : "none") : undefined}
      className={clsx("p-0 text-xs font-body-semibold text-subtle uppercase select-none", layout && "relative", align === "right" ? "text-right" : "text-left", className)}
    >
      <div
        // The whole cell sorts with the mouse; the button is what the keyboard reaches, and the grip never sorts
        onClick={sortable ? (e) => { if (e.target === e.currentTarget) onSort(field); } : undefined}
        className={clsx("group flex items-center gap-1.5 px-4 py-3", align === "right" && "justify-end", sortable && "cursor-pointer")}
      >
        {grip}
        {sortable ? (
          <button
            type="button"
            onClick={() => onSort(field)}
            className={clsx(
              "inline-flex items-center gap-1 uppercase cursor-pointer group-hover:text-secondary-text transition-colors",
              align === "right" && "flex-row-reverse",
              order && "text-body",
            )}
          >
            {children}
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
              className={clsx("w-3 h-3 shrink-0 transition", order ? "opacity-100" : "opacity-0 group-hover:opacity-40", order === "desc" && "rotate-180")}>
              <path d="m6 12 4-4 4 4" />
            </svg>
          </button>
        ) : (
          children
        )}
      </div>
      {layout && <ResizeHandle layout={layout} />}
    </th>
  );
}
