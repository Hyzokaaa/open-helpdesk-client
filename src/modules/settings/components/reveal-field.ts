import { SETTING_ATTR } from "../domain/settings-menu";

/**
 * Taking someone to a setting found by the search: the field marked with its id is scrolled into
 * view inside the page, its first control focused, and a frame shows it for a moment. Shared by
 * the workspace and system settings and by My account.
 */

/** The nearest ancestor that scrolls: the dashboard's content, or a panel. */
export function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}

/**
 * How a field found by the search stands out for a moment once it is in view: the frame fades in
 * while it closes in on the field, holds, then fades out. Without motion it just shows and goes.
 */
const FRAME = ["outline-2", "rounded-md"];
const FRAME_MOTION = ["transition-[outline-color,outline-offset]", "duration-500", "ease-out", "motion-reduce:transition-none"];
const FRAME_OFF = ["outline-transparent", "outline-offset-8"];
const FRAME_ON = ["outline-primary", "outline-offset-4"];
/** Once the smooth scroll has mostly landed, so the frame is seen arriving. */
const FRAME_IN_MS = 250;
const FRAME_HOLD_MS = 1400;
const FRAME_FADE_MS = 500;
/** Long enough for a section that loads its data first; after that the field is not there. */
const WAIT_MS = 5000;

/**
 * Brings the field marked with the id into view inside the root, and its first control into
 * focus; when the section is still loading, as soon as the field appears.
 */
export function revealField(root: HTMLElement, field: string): () => void {
  const selector = `[${SETTING_ATTR}="${CSS.escape(field)}"]`;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let framed: HTMLElement | null = null;
  // Another field chosen, or the section left, mid-animation: no frame stays behind
  const clear = () => {
    timers.forEach((t) => window.clearTimeout(t));
    framed?.classList.remove(...FRAME, ...FRAME_MOTION, ...FRAME_OFF, ...FRAME_ON);
  };
  const reveal = (el: HTMLElement) => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Only the section's own scroller moves: scrollIntoView would also move the page around it
    const scroller = scrollParent(el);
    if (scroller) {
      const box = el.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      // Centred when it fits, its top a little under the edge when it does not
      const offset = box.height < view.height ? (view.height - box.height) / 2 : 16;
      scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + box.top - view.top - offset), behavior: still ? "auto" : "smooth" });
    }
    el.querySelector<HTMLElement>("input, select, textarea, button, [tabindex]:not([tabindex=\"-1\"])")?.focus({ preventScroll: true });
    framed = el;
    // Invisible first, and only then animated: otherwise it fades from the text colour
    el.classList.add(...FRAME, ...FRAME_OFF);
    el.getBoundingClientRect();
    el.classList.add(...FRAME_MOTION);
    later(FRAME_IN_MS, () => { el.classList.remove(...FRAME_OFF); el.classList.add(...FRAME_ON); });
    later(FRAME_IN_MS + FRAME_HOLD_MS, () => { el.classList.remove(...FRAME_ON); el.classList.add(...FRAME_OFF); });
    later(FRAME_IN_MS + FRAME_HOLD_MS + FRAME_FADE_MS, () => el.classList.remove(...FRAME, ...FRAME_MOTION, ...FRAME_OFF));
  };
  const now = root.querySelector<HTMLElement>(selector);
  if (now) {
    reveal(now);
    return clear;
  }
  const observer = new MutationObserver(() => {
    const el = root.querySelector<HTMLElement>(selector);
    if (el) { observer.disconnect(); reveal(el); }
  });
  observer.observe(root, { childList: true, subtree: true });
  const giveUp = window.setTimeout(() => observer.disconnect(), WAIT_MS);
  return () => { observer.disconnect(); window.clearTimeout(giveUp); clear(); };
}
