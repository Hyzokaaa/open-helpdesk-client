import type { TranslationKey } from "@modules/app/i18n/translations";

/**
 * "Read emails from": the moment below which a mailbox never reads. The server keeps an instant
 * (or null: everything in the folder); the form offers moments people think in and turns the one
 * chosen into that instant, in this browser's time zone.
 */
export type ReadFromOption =
  /** Edit sheet and resume: leave the saved moment as it is (nothing is sent) */
  | "keep"
  /** Resume only: from when it was paused, so nothing that arrived meanwhile is skipped; the server works out the instant */
  | "since-paused"
  | "now"
  | "today"
  | "last-7-days"
  | "last-30-days"
  | "custom"
  | "everything";

/** What is known about a paused mailbox when it is resumed. */
export interface PausedState {
  pausedAt?: string | null;
  lastSyncAt?: string | null;
}

/**
 * Whether "Since it was paused" means anything: only for a mailbox that did read before its pause.
 * One created paused, imported, or paused before the server kept the moment keeps its own moment instead.
 */
export function canResumeSincePaused(state: PausedState = {}): boolean {
  return !!state.pausedAt && !!state.lastSyncAt;
}

/** The options offered where the moment is chosen, the default first. */
export function readFromOptions(where: "add" | "edit" | "resume", paused?: PausedState): ReadFromOption[] {
  const common: ReadFromOption[] = ["now", "today", "last-7-days", "last-30-days", "custom", "everything"];
  if (where === "edit") return ["keep", ...common];
  // "Keep as it is" is always there, so a moment chosen while paused is not lost on resume
  if (where === "resume") return canResumeSincePaused(paused) ? ["since-paused", "keep", ...common] : ["keep", ...common];
  return common;
}

/** True for the options that read emails older than the moment they are chosen, so old tickets can appear at once. */
export function readsBackInTime(option: ReadFromOption): boolean {
  return option === "today" || option === "last-7-days" || option === "last-30-days" || option === "custom" || option === "everything";
}

/**
 * The amber warning under the option: reading the whole folder (chosen, or kept because nothing was saved)
 * can open many tickets at once; any other read back in time can send customers emails about old ones.
 */
export function readFromWarning(option: ReadFromOption, hint: ReadFromHint): "everything" | "old" | null {
  if (hint.key === "everything") return "everything";
  return readsBackInTime(option) ? "old" : null;
}

/**
 * The hint under "Read emails from", worked out from the option chosen so it never says the
 * opposite of it: a moment reads as "from {when} on", none (everything) as the whole folder.
 */
export type ReadFromHint =
  | { key: "now" | "today" | "last-7-days" | "last-30-days" | "since-paused" | "everything" | "fromMissing" }
  | { key: "from"; when: string };

export function readFromHint(option: ReadFromOption, now: Date, extra: { custom?: CustomReadFrom; saved?: string | null } = {}): ReadFromHint {
  // "Keep as it is" says what the saved moment does: a date, or everything when there is none
  if (option === "keep") return extra.saved ? { key: "from", when: extra.saved } : { key: "everything" };
  if (option === "custom") {
    const instant = readFromInstant("custom", now, { custom: extra.custom });
    return instant ? { key: "from", when: instant } : { key: "fromMissing" };
  }
  return { key: option };
}

/** The hint written out, with the moment in the viewer's format. */
export function readFromHintText(hint: ReadFromHint, t: (key: TranslationKey) => string, formatDate: (iso: string) => string): string {
  if (hint.key === "from") return t("emailAddresses.readFrom.hint.from").replace("{when}", formatDate(hint.when));
  return t(`emailAddresses.readFrom.hint.${hint.key}`);
}

/** A date and time typed in the form: "YYYY-MM-DD" and "HH:MM", in this browser's time zone. */
export interface CustomReadFrom {
  date: string;
  time: string;
}

export type CustomReadFromProblem = "missing" | "invalid" | "future";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The local moment a typed date and time stand for, or null when they are not one. An empty time is midnight. */
export function customInstant(custom: CustomReadFrom): Date | null {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(custom.date.trim());
  if (!date) return null;
  const time = custom.time.trim() ? /^(\d{2}):(\d{2})$/.exec(custom.time.trim()) : ["", "00", "00"];
  if (!time) return null;
  const [y, m, d] = [Number(date[1]), Number(date[2]), Number(date[3])];
  const [hh, mm] = [Number(time[1]), Number(time[2])];
  if (hh > 23 || mm > 59) return null;
  const local = new Date(y, m - 1, d, hh, mm, 0, 0);
  // 2026-02-31 rolls over to March: not a date anyone meant
  if (local.getFullYear() !== y || local.getMonth() !== m - 1 || local.getDate() !== d) return null;
  return local;
}

/** What is wrong with a typed date and time, if anything: a moment still to come reads nothing, so it is refused. */
export function customReadFromProblem(custom: CustomReadFrom, now: Date): CustomReadFromProblem | null {
  if (!custom.date.trim()) return "missing";
  const instant = customInstant(custom);
  if (!instant) return "invalid";
  return instant.getTime() > now.getTime() ? "future" : null;
}

/**
 * The instant to send for an option, as an ISO string; null for everything in the folder, and
 * undefined when there is nothing to send: the saved moment is kept, the typed one is not valid, or
 * (since it was paused) the server works it out.
 */
export function readFromInstant(
  option: ReadFromOption,
  now: Date,
  extra: { custom?: CustomReadFrom } = {},
): string | null | undefined {
  switch (option) {
    case "keep": return undefined;
    case "since-paused": return undefined;
    case "everything": return null;
    case "now": return now.toISOString();
    case "today": return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    case "last-7-days": return new Date(now.getTime() - 7 * DAY_MS).toISOString();
    case "last-30-days": return new Date(now.getTime() - 30 * DAY_MS).toISOString();
    case "custom": {
      if (!extra.custom || customReadFromProblem(extra.custom, now)) return undefined;
      return customInstant(extra.custom)!.toISOString();
    }
  }
}

/** The body of a resume request. */
export interface ResumeRequest {
  readFrom?: string | null;
  sincePaused?: boolean;
}

/**
 * What to send when resuming. "Since it was paused" asks the server for it, because the safe instant is
 * the last good read before the pause (emails that arrived between that read and the pause are not lost).
 */
export function resumeRequest(option: ReadFromOption, now: Date, extra: { custom?: CustomReadFrom } = {}): ResumeRequest {
  if (option === "since-paused") return { sincePaused: true };
  const readFrom = readFromInstant(option, now, extra);
  return readFrom === undefined ? {} : { readFrom };
}

/** The date and time inputs filled with a saved instant, in this browser's time zone (to start "From a date…" from it). */
export function customFromInstant(iso: string | null | undefined): CustomReadFrom {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
