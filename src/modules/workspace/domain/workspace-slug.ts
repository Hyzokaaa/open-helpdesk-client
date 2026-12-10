import type { TranslationKey } from "@modules/app/i18n/translations";

const SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Kept in step with the server's list (backend workspace-slug.ts). */
const RESERVED = new Set(["new", "check-slug", "resolve-slug", "deleted", "import", "kb", "tickets"]);

/** What is wrong with a typed workspace address, as a message key; null when it may be tried. */
export function slugProblem(slug: string): TranslationKey | null {
  // Emptied: every workspace keeps one, so say why rather than only how long
  if (slug.length === 0) return "workspaceSettings.slugRequired";
  if (slug.length < 3 || slug.length > 50) return "workspaceSettings.slugLength";
  if (!SHAPE.test(slug)) return "workspaceSettings.slugShape";
  if (RESERVED.has(slug)) return "workspaceSettings.slugReserved";
  return null;
}

/** The message for the server's answer to a refused change (its text is in English). */
export function slugSaveErrorKey(message: string | undefined): TranslationKey {
  if (!message) return "workspaceSettings.updateError";
  if (message.includes("already taken")) return "workspaceSettings.slugTaken";
  if (message.includes("changed recently")) return "workspaceSettings.slugTooSoon";
  if (message.includes("reserved")) return "workspaceSettings.slugReserved";
  return "workspaceSettings.updateError";
}
