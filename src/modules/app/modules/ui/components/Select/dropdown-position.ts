/** The tallest a dropdown list gets (16rem); it scrolls past that. */
export const DROPDOWN_MAX_HEIGHT = 256;
const GAP = 4;
const MARGIN = 8;

export interface DropdownPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

/**
 * Where a dropdown opens next to its button: below it, unless it does not fit there and there is
 * more room above, and never taller than the room it has.
 */
export function dropdownPosition(
  button: { top: number; bottom: number; left: number; width: number },
  viewportHeight: number,
): DropdownPosition {
  const below = viewportHeight - button.bottom - GAP - MARGIN;
  const above = button.top - GAP - MARGIN;
  const { left, width } = button;
  if (below >= DROPDOWN_MAX_HEIGHT || below >= above) {
    return { top: button.bottom + GAP, left, width, maxHeight: Math.min(DROPDOWN_MAX_HEIGHT, Math.max(below, 0)) };
  }
  return { bottom: viewportHeight - button.top + GAP, left, width, maxHeight: Math.min(DROPDOWN_MAX_HEIGHT, above) };
}
