import type { ReactNode } from "react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import clsx from "clsx";
import type { LayoutColumn } from "../domain/table-layout";
import type { TableLayoutControls } from "../hooks/useTableLayout";
import { ColumnsMenuHeader } from "./ColumnsMenu";
import { keepInRow } from "../domain/keep-in-row";

interface Props<T extends LayoutColumn> {
  layout: TableLayoutControls<T>;
  /** The name of each column, for the columns menu. */
  labelOf: (column: T) => string;
  /** One ColumnHeader per visible column, with `layout={layout.headerProps(column.key)}`. */
  children: (column: T) => ReactNode;
  /** Cells before the columns that never move (a select-all checkbox). */
  before?: ReactNode;
  className?: string;
  /** Extra classes for the last cell, the one with the columns button (already sticky at the right). */
  menuClassName?: string;
}

const MODIFIERS = [keepInRow];

/**
 * A table's header row arranged with useTableLayout: its columns move by dragging their grip,
 * resize by dragging their right border, and the last cell holds the columns menu. Each body row
 * draws `layout.columns` in the same order and ends with one more cell (the row's actions, or empty).
 */
export default function LayoutHeaderRow<T extends LayoutColumn>({ layout, labelOf, children, before, className, menuClassName }: Props<T>) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  return (
    // Its hidden screen-reader texts go to the body: a <div> cannot sit inside <thead>
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={layout.onDragEnd} modifiers={MODIFIERS} accessibility={{ container: document.body }}>
      <SortableContext items={layout.sortableIds} strategy={horizontalListSortingStrategy}>
        <tr className={clsx("border-b border-border-card bg-surface-hover", className)}>
          {before}
          {layout.columns.map((column) => children(column))}
          <ColumnsMenuHeader layout={layout} labelOf={labelOf} className={menuClassName} />
        </tr>
      </SortableContext>
    </DndContext>
  );
}
