const GAP = 4;
const MARGIN = 8;

export interface MenuPosition {
  top?: number;
  bottom?: number;
  /** The menu's right edge lines up with the button's. */
  right: number;
  maxHeight: number;
}

/**
 * Where a menu opens next to its button: below it, unless it does not fit there and there is
 * more room above (the last row of a table), and never taller than the room it has, so it
 * scrolls instead of running off the window.
 */
export function menuPosition(
  button: { top: number; bottom: number; right: number },
  menuHeight: number,
  viewportHeight: number,
): MenuPosition {
  const below = viewportHeight - button.bottom - GAP - MARGIN;
  const above = button.top - GAP - MARGIN;
  const { right } = button;
  if (menuHeight <= below || below >= above) {
    return { top: button.bottom + GAP, right, maxHeight: Math.max(below, 0) };
  }
  return { bottom: viewportHeight - button.top + GAP, right, maxHeight: Math.max(above, 0) };
}
