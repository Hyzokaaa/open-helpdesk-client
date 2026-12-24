/**
 * Who is told of what on a ticket, for one side of it (its customers, or its agents): the events
 * that are off ("all": nobody is told of anything) and the ways that are off, for every event. A
 * notice goes out only when both its event and its way are on.
 */
export interface NoticeChoice<E extends string = string, C extends string = string> {
  muted: E[] | "all";
  mutedChannels: C[];
}

/** How it reads in the editor: nobody told, told of everything, or told of the events chosen. */
export type NoticeMode = "none" | "all" | "select";
export const NOTICE_MODES: NoticeMode[] = ["all", "select", "none"];

export const TEAM_NOTICE_EVENTS = ["created", "customer-reply", "team-comment", "assignment", "mention", "status-changed", "reopened", "transfer", "sla-breached"] as const;
export type TeamNoticeEvent = (typeof TEAM_NOTICE_EVENTS)[number];
/** The ways the team hears of a ticket: each person's own (in the app, by email, in their chat) and the chat rooms. */
export const TEAM_NOTICE_WAYS = ["inApp", "email", "matrix", "rooms"] as const;
export type TeamNoticeWay = (typeof TEAM_NOTICE_WAYS)[number];
/** The ways the customer side hears of a ticket. */
export const CUSTOMER_NOTICE_WAYS = ["inApp", "email"] as const;
export type CustomerNoticeWay = (typeof CUSTOMER_NOTICE_WAYS)[number];

export const EVERYTHING_ON: NoticeChoice<never, never> = { muted: [], mutedChannels: [] };

/** Nobody is told of anything: every event is off, or every way is. */
export function tellsNothing(choice: NoticeChoice, events: readonly string[], ways: readonly string[]): boolean {
  return choice.muted === "all" || events.every((e) => choice.muted.includes(e)) || ways.every((w) => choice.mutedChannels.includes(w));
}

/** Everything is told, by every way. */
export function tellsEverything(choice: NoticeChoice): boolean {
  return choice.muted !== "all" && choice.muted.length === 0 && choice.mutedChannels.length === 0;
}

export function noticeModeOf(choice: NoticeChoice, events: readonly string[], ways: readonly string[]): NoticeMode {
  if (tellsNothing(choice, events, ways)) return "none";
  return choice.muted.length === 0 ? "all" : "select";
}

/** The events that are told, in their usual order. */
export function eventsTold<E extends string>(choice: NoticeChoice<E, string>, events: readonly E[]): E[] {
  return choice.muted === "all" ? [] : events.filter((e) => !choice.muted.includes(e));
}

/** The ways it is told by, in their usual order. */
export function waysTold<C extends string>(choice: NoticeChoice<string, C>, ways: readonly C[]): C[] {
  return choice.muted === "all" ? [] : ways.filter((w) => !choice.mutedChannels.includes(w));
}

/**
 * The choice after picking a mode. "All" and "select" keep the ways that were on (every way, coming
 * from nobody told); "select" keeps the events that were off.
 */
export function withNoticeMode<E extends string, C extends string>(choice: NoticeChoice<E, C>, mode: NoticeMode, ways: readonly C[]): NoticeChoice<E, C> {
  if (mode === "none") return { muted: "all", mutedChannels: [] };
  const everyWayOff = ways.every((w) => choice.mutedChannels.includes(w));
  const mutedChannels = choice.muted === "all" || everyWayOff ? [] : choice.mutedChannels;
  return { muted: mode === "all" || choice.muted === "all" ? [] : choice.muted, mutedChannels };
}

/** One event told or not; the others as they were. */
export function withNoticeEvent<E extends string, C extends string>(choice: NoticeChoice<E, C>, event: E, told: boolean, events: readonly E[]): NoticeChoice<E, C> {
  const now = told ? [...eventsTold(choice, events), event] : eventsTold(choice, events).filter((e) => e !== event);
  return { muted: events.filter((e) => !now.includes(e)), mutedChannels: choice.mutedChannels };
}

/** One way on or off; the others as they were. */
export function withNoticeWay<E extends string, C extends string>(choice: NoticeChoice<E, C>, way: C, on: boolean, ways: readonly C[]): NoticeChoice<E, C> {
  const off = ways.filter((w) => (w === way ? !on : choice.mutedChannels.includes(w)));
  return { muted: choice.muted, mutedChannels: off };
}

/** As it is saved: nobody told is "all" with no ways, and both lists in their usual order. */
export function cleanNoticeChoice<E extends string, C extends string>(choice: NoticeChoice<E, C>, events: readonly E[], ways: readonly C[]): NoticeChoice<E, C> {
  if (tellsNothing(choice, events, ways)) return { muted: "all", mutedChannels: [] };
  return {
    muted: events.filter((e) => (choice.muted as E[]).includes(e)),
    mutedChannels: ways.filter((w) => choice.mutedChannels.includes(w)),
  };
}

/** The choice without the events that are not offered, as the editor shows it: nobody told, when only those were. */
export function withoutNoticeEvents<E extends string, C extends string>(choice: NoticeChoice<E, C>, hidden: readonly E[], events: readonly E[]): NoticeChoice<E, C> {
  if (choice.muted === "all" || hidden.length === 0) return choice;
  const told = eventsTold(choice, events).some((e) => !hidden.includes(e));
  return told ? { ...choice, muted: choice.muted.filter((e) => !hidden.includes(e)) } : { muted: "all", mutedChannels: [] };
}

/**
 * What to save after editing a choice without its hidden events: those stay as they were, told or
 * not. So "none" lists the others one by one when a hidden one was told, and "all" leaves off a
 * hidden one that was off. Nobody told of the others, the ways stay too, for the hidden ones.
 */
export function keepingNoticeEvents<E extends string, C extends string>(saved: NoticeChoice<E, C>, next: NoticeChoice<E, C>, hidden: readonly E[], events: readonly E[]): NoticeChoice<E, C> {
  const off = hidden.filter((e) => saved.muted === "all" || saved.muted.includes(e));
  if (next.muted === "all" && off.length === hidden.length) return next;
  const muted = events.filter((e) => (hidden.includes(e) ? off.includes(e) : next.muted === "all" || next.muted.includes(e)));
  return { muted, mutedChannels: next.muted === "all" ? saved.mutedChannels : next.mutedChannels };
}

export function sameNoticeChoice(a: NoticeChoice, b: NoticeChoice): boolean {
  return JSON.stringify([a.muted === "all" ? "all" : [...a.muted].sort(), [...a.mutedChannels].sort()])
    === JSON.stringify([b.muted === "all" ? "all" : [...b.muted].sort(), [...b.mutedChannels].sort()]);
}

/**
 * The choice in a few words: "None", "All", "Only a, b" or "All but a", and the ways when some are
 * off. `eventLabel` and `wayLabel` name each item; `t` gives the fixed words.
 */
export function noticeChoiceSummary<E extends string, C extends string>(
  choice: NoticeChoice<E, C>,
  events: readonly E[],
  ways: readonly C[],
  eventLabel: (event: E) => string,
  wayLabel: (way: C) => string,
  t: (key: any) => string,
): string {
  if (tellsNothing(choice, events, ways)) return t("noticeChoice.summary.none");
  const told = eventsTold(choice, events);
  const off = events.filter((e) => !told.includes(e));
  const list = (items: E[]) => items.map((e) => eventLabel(e).toLowerCase()).join(", ");
  const what = off.length === 0
    ? t("noticeChoice.summary.all")
    : told.length <= off.length
      ? t("noticeChoice.summary.only").replace("{events}", list(told))
      : t("noticeChoice.summary.allBut").replace("{events}", list(off));
  const by = waysTold(choice, ways);
  if (by.length === ways.length) return what;
  return `${what}, ${t("noticeChoice.summary.by").replace("{ways}", by.map((w) => wayLabel(w).toLowerCase()).join(", "))}`;
}
