/** The keys that move the highlight through a list of options or menu items. */
export type ListNavigationKey = "ArrowDown" | "ArrowUp" | "Home" | "End";

export function isListNavigationKey(key: string): key is ListNavigationKey {
  return key === "ArrowDown" || key === "ArrowUp" || key === "Home" || key === "End";
}

interface MoveOptions {
  /** Menus go round from the last item to the first; listboxes stop at the ends. */
  wrap?: boolean;
  /** Items the highlight skips. All of them count when not given. */
  isEnabled?: (index: number) => boolean;
}

/**
 * Where the highlight goes after a navigation key. `current` is -1 when nothing is highlighted
 * yet: ArrowDown then goes to the first item and ArrowUp to the last. Returns -1 when no item
 * can take it.
 */
export function moveActive(key: ListNavigationKey, current: number, count: number, options: MoveOptions = {}): number {
  const { wrap = false, isEnabled = () => true } = options;
  if (count === 0) return -1;

  const firstFrom = (start: number, step: 1 | -1): number => {
    for (let i = start; i >= 0 && i < count; i += step) if (isEnabled(i)) return i;
    return -1;
  };

  if (key === "Home") return firstFrom(0, 1);
  if (key === "End") return firstFrom(count - 1, -1);

  const step = key === "ArrowDown" ? 1 : -1;
  if (current < 0) return step === 1 ? firstFrom(0, 1) : firstFrom(count - 1, -1);

  const next = firstFrom(current + step, step);
  if (next !== -1) return next;
  if (!wrap) return isEnabled(current) ? current : -1;
  return step === 1 ? firstFrom(0, 1) : firstFrom(count - 1, -1);
}

/**
 * Typing a letter jumps to the next item whose text starts with what was typed, searching
 * after the highlighted one and coming round to the start, like a native select. Returns -1
 * when nothing matches.
 */
export function typeaheadMatch(
  labels: string[],
  query: string,
  current: number,
  isEnabled: (index: number) => boolean = () => true,
): number {
  const q = query.toLowerCase();
  if (!q || labels.length === 0) return -1;
  // Repeating one letter cycles through the items that start with it; a longer query keeps
  // the current item when it still matches.
  const sameLetter = q.length > 1 && [...q].every((c) => c === q[0]);
  const needle = sameLetter ? q[0] : q;
  const start = q.length === 1 || sameLetter ? current + 1 : Math.max(current, 0);
  for (let n = 0; n < labels.length; n++) {
    const i = (start + n) % labels.length;
    if (isEnabled(i) && labels[i].toLowerCase().startsWith(needle)) return i;
  }
  return -1;
}

/** A printable character typed without modifiers, which typeahead takes. */
export function isTypeaheadKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean {
  return e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey;
}
