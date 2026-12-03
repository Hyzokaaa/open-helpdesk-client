/** What the email template screens decide on their own: the state of each email, the variables and what a customer gets. */
import type { EmailTemplateDetail, EmailTemplateField, EmailTemplateKind, EmailTemplateListItem, EmailTemplateTexts, EmailTemplatesOverview } from "../services/email-template.service";

/** One line, no formatting. */
export const SINGLE_LINE_FIELDS: EmailTemplateField[] = ["subject", "headline"];

/** A variable as it is written: {{name}}, spaces inside allowed (the server reads it the same way). */
export const VARIABLE_TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g;

export type VariableState = "ok" | "unavailable" | "unknown";

/** Whether a variable exists and means something in this email. */
export function variableState(name: string, kind: EmailTemplateKind, variables: EmailTemplatesOverview["variables"]): VariableState {
  const found = variables.find((v) => v.name === name);
  if (!found) return "unknown";
  return found.kinds.includes(kind) ? "ok" : "unavailable";
}

/** The variables written in a text, in order, repeated as written. */
export function variablesIn(text: string | null | undefined): string[] {
  return [...(text ?? "").matchAll(VARIABLE_TOKEN)].map((m) => m[1]);
}

/** A formatted text with nothing in it: the editor writes "<p></p>" for an empty one. */
export function isBlank(text: string | null | undefined): boolean {
  if (!text) return true;
  return text.replace(/<br\s*\/?>/gi, "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() === "";
}

/** The texts with every blank field as null, the way they are saved and compared. */
export function normalizeTexts(fields: EmailTemplateField[], texts: EmailTemplateTexts | null | undefined): EmailTemplateTexts {
  return Object.fromEntries(fields.map((f) => {
    const value = texts?.[f] ?? null;
    return [f, isBlank(value) ? null : SINGLE_LINE_FIELDS.includes(f) ? value!.trim() : value];
  }));
}

/** Nothing written in any field. */
export function isEmptyTexts(fields: EmailTemplateField[], texts: EmailTemplateTexts | null | undefined): boolean {
  return fields.every((f) => isBlank(texts?.[f]));
}

export function sameTexts(fields: EmailTemplateField[], a: EmailTemplateTexts | null | undefined, b: EmailTemplateTexts | null | undefined): boolean {
  const na = normalizeTexts(fields, a);
  const nb = normalizeTexts(fields, b);
  return fields.every((f) => na[f] === nb[f]);
}

/** The base of a language code: "es-ES" → "es". */
export function baseLanguage(lang: string | null | undefined): string {
  return (lang ?? "").toLowerCase().split(/[-_]/)[0];
}

/**
 * The language a reader gets among those written: theirs, then the workspace's, then the app's
 * order, then any. The same order the server follows.
 */
export function pickLanguage(written: string[], lang: string, workspaceLang: string | null | undefined, appLanguages: string[]): string | null {
  if (written.length === 0) return null;
  const order = [baseLanguage(lang), ...(workspaceLang ? [baseLanguage(workspaceLang)] : []), ...appLanguages];
  for (const wanted of order) {
    const found = written.find((l) => baseLanguage(l) === wanted);
    if (found) return found;
  }
  return written[0];
}

export type TemplateSource = "mailbox" | "workspace" | "builtin";

export interface Effect {
  /** Who writes what a reader of that language receives. */
  source: TemplateSource;
  /** In which language; for the app's text, the reader's when the app has it. */
  lang: string;
}

/**
 * What a customer who reads `lang` receives today, from what is saved: the address's own text
 * while it has them on, then the workspace's, then the app's (in the reader's language when the
 * app has it, else the workspace's, else English).
 */
export function effectFor(props: {
  lang: string;
  workspaceLang: string | null | undefined;
  appLanguages: string[];
  mailboxWritten?: string[] | null;
  mailboxEnabled?: boolean;
  workspaceWritten: string[];
}): Effect {
  if (props.mailboxEnabled && props.mailboxWritten?.length) {
    return { source: "mailbox", lang: pickLanguage(props.mailboxWritten, props.lang, props.workspaceLang, props.appLanguages)! };
  }
  if (props.workspaceWritten.length) {
    return { source: "workspace", lang: pickLanguage(props.workspaceWritten, props.lang, props.workspaceLang, props.appLanguages)! };
  }
  const lang = baseLanguage(props.lang);
  if (props.appLanguages.includes(lang)) return { source: "builtin", lang };
  const ws = baseLanguage(props.workspaceLang);
  return { source: "builtin", lang: props.appLanguages.includes(ws) ? ws : "en" };
}

export interface TemplateStatus {
  customized: boolean;
  /** The languages the workspace did not write, while it wrote some. */
  missing: string[];
}

/** Whether the workspace wrote its own text for an email, and in which languages it did not. */
export function templateStatus(languages: string[], written: string[]): TemplateStatus {
  if (written.length === 0) return { customized: false, missing: [] };
  return { customized: true, missing: languages.filter((l) => !written.includes(l)) };
}

/** The workspace's footer is missing its opening hours in some language it wrote them in others. */
export function footerHoursMissing(languages: string[], hours: Record<string, string>): string[] {
  const written = languages.filter((l) => (hours[l] ?? "").trim() !== "");
  return written.length === 0 ? [] : languages.filter((l) => !written.includes(l));
}

/** The addresses with their own texts in use, and for which emails. */
export function addressesWithOwnTexts(overview: EmailTemplatesOverview): { mailboxId: string; kinds: EmailTemplateKind[] }[] {
  return overview.mailboxesWithOwnTemplates.map((mailboxId) => ({
    mailboxId,
    kinds: overview.templates.filter((t) => t.mailboxes.some((m) => m.mailboxId === mailboxId)).map((t) => t.kind),
  }));
}

/** The editor's drafts: one per language, starting from what is saved. */
export function draftsFrom(detail: EmailTemplateDetail, languages: string[]): Record<string, EmailTemplateTexts> {
  return Object.fromEntries(languages.map((l) => [l, normalizeTexts(detail.fields, detail.saved[l] ?? null)]));
}

/** The languages whose draft differs from what is saved. */
export function changedLanguages(detail: EmailTemplateDetail, drafts: Record<string, EmailTemplateTexts>): string[] {
  return Object.keys(drafts).filter((l) => !sameTexts(detail.fields, drafts[l], detail.saved[l] ?? null));
}

/** What a list row says of the addresses that word an email their own way. */
export function mailboxesOf(item: EmailTemplateListItem, enabled: string[]): string[] {
  return item.mailboxes.filter((m) => enabled.includes(m.mailboxId)).map((m) => m.mailboxId);
}
