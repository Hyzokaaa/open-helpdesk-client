import type { Modifier } from "@dnd-kit/core";

/**
 * Keeps a dragged column header inside its header row, moving only sideways. Without it a header
 * dragged past the edge widens the scrolling area, the table scrolls after it and the header runs
 * away thousands of pixels.
 */
export const keepInRow: Modifier = ({ transform, draggingNodeRect, containerNodeRect }) => {
  const x = transform.x;
  if (!draggingNodeRect || !containerNodeRect) return { ...transform, y: 0 };
  const min = containerNodeRect.left - draggingNodeRect.left;
  const max = containerNodeRect.left + containerNodeRect.width - draggingNodeRect.right;
  return { ...transform, x: Math.min(Math.max(x, min), Math.max(min, max)), y: 0 };
};
