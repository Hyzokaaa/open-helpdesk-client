import { useLayoutEffect, useRef, type RefObject } from "react";
import { columnDragRule } from "../domain/column-drag-rule";

let lastTableId = 0;

/**
 * While a column is dragged, moves its body cells with its header (and those of the columns making
 * way), through a CSS rule of its own: the rows are not drawn again on every move, and every table
 * using LayoutHeaderRow gets it. The rule goes away when the drag ends or the header leaves.
 */
export default function useColumnDragMirror(header: RefObject<HTMLTableCellElement | null>, transform: string | undefined, transition: string | undefined, dragging: boolean) {
  const style = useRef<HTMLStyleElement | null>(null);

  useLayoutEffect(() => {
    const th = header.current;
    const table = th?.closest("table");
    if (!th || !table || !transform) {
      style.current?.remove();
      style.current = null;
      return;
    }
    table.dataset.layoutId ||= String(++lastTableId);
    if (!style.current) {
      style.current = document.createElement("style");
      document.head.appendChild(style.current);
    }
    style.current.textContent = columnDragRule({ tableId: table.dataset.layoutId, index: th.cellIndex, transform, transition, dragging });
  }, [header, transform, transition, dragging]);

  useLayoutEffect(() => () => {
    style.current?.remove();
    style.current = null;
  }, []);
}
