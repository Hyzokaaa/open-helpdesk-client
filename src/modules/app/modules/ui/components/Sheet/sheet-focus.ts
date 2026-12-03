/** Marks a sheet's close button, which never takes the focus when the sheet opens. */
export const SHEET_CLOSE_ATTRIBUTE = "data-sheet-close";

/**
 * What takes the focus when a sheet opens: an element the content marked with autofocus (the
 * attribute, or data-autofocus, since React's autoFocus prop leaves no attribute), else the
 * first focusable element that is not the close button, so Enter does not close the sheet
 * straight away. Null when there is none; the sheet then focuses itself.
 */
export function initialFocusTarget(content: ParentNode, focusableSelector: string): HTMLElement | null {
  const marked = content.querySelector<HTMLElement>("[autofocus], [data-autofocus]");
  if (marked) return marked;
  const focusable = Array.from(content.querySelectorAll<HTMLElement>(focusableSelector));
  return focusable.find((el) => !el.hasAttribute(SHEET_CLOSE_ATTRIBUTE)) ?? null;
}
