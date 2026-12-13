import type { CustomerNoticeWay, NoticeChoice } from "./notice-choice";
/**
 * The emails a ticket's customers receive, by kind. The same value lives on a mailbox (the
 * template for its new tickets) and on each ticket (a snapshot taken when it was created, that
 * can be changed on the ticket alone). The kinds do not name a channel.
 */
export const CUSTOMER_NOTICE_KINDS = ["received", "reply", "status-changed", "reopened", "satisfaction-survey"] as const;

export type CustomerNoticeKind = (typeof CUSTOMER_NOTICE_KINDS)[number];

/** The kinds not sent, or "all": nothing at all, including kinds added later. */
export type CustomerNoticesMuted = CustomerNoticeKind[] | "all";

/** Who left a ticket's customer emails as they are. */
export interface CustomerNoticesSetBy {
  /** automatic-sender: the email that opened it came from a robot (its label says how it was told), so nothing is sent back */
  by: "mailbox" | "rule" | "agent" | "import" | "automatic-sender";
  /** The mailbox address, the rule's or the person's name */
  label?: string;
  id?: string;
  at: string;
}

export interface CustomerNotices {
  muted: CustomerNoticesMuted;
  /**
   * The ways that are off for every kind. Present: a notice goes out only when its kind and its way
   * are on, in the app too. Absent (written before the ways existed, or by a mailbox): the muted
   * kinds are emails only.
   */
  mutedChannels?: CustomerNoticeWay[];
  setBy?: CustomerNoticesSetBy | null;
}

/**
 * A ticket's customer notices as the choice the editor takes. Without ways, what was muted were
 * emails: every one muted is "everything, but not by email"; some muted are shown as those kinds off.
 */
export function customerChoiceOf(notices: CustomerNotices | null | undefined): NoticeChoice<CustomerNoticeKind, CustomerNoticeWay> {
  if (!notices) return { muted: [], mutedChannels: [] };
  if (notices.mutedChannels) return { muted: notices.muted, mutedChannels: notices.mutedChannels };
  return notices.muted === "all" ? { muted: [], mutedChannels: ["email"] } : { muted: notices.muted, mutedChannels: [] };
}

/** What an older server, which sends nothing, means: every kind is sent. */
export const ALL_ON: CustomerNotices = { muted: [] };

/** Whether one kind is not sent. */
export function isNoticeMuted(notices: CustomerNotices | null | undefined, kind: CustomerNoticeKind): boolean {
  const muted = notices?.muted ?? [];
  return muted === "all" || muted.includes(kind);
}

/** The kinds not sent, in the order they are listed. */
export function mutedKinds(notices: CustomerNotices | null | undefined): CustomerNoticeKind[] {
  return CUSTOMER_NOTICE_KINDS.filter((kind) => isNoticeMuted(notices, kind));
}

/** Nothing reaches the customers: muted as a whole, or every kind one by one. */
export function sendsNothing(notices: CustomerNotices | null | undefined): boolean {
  return notices?.muted === "all" || mutedKinds(notices).length === CUSTOMER_NOTICE_KINDS.length;
}

/** Every kind is sent. */
export function sendsEverything(notices: CustomerNotices | null | undefined): boolean {
  return mutedKinds(notices).length === 0;
}

/**
 * Turns one kind on or off. Turning one on while everything was muted lists the others one by
 * one, so only that kind starts being sent.
 */
export function withNotice(muted: CustomerNoticesMuted, kind: CustomerNoticeKind, on: boolean): CustomerNoticeKind[] {
  const current = muted === "all" ? [...CUSTOMER_NOTICE_KINDS] : muted;
  const next = on ? current.filter((k) => k !== kind) : [...current, kind];
  return CUSTOMER_NOTICE_KINDS.filter((k) => next.includes(k));
}

/** The same muted value, compared without caring about the order of the kinds. */
export function sameMuted(a: CustomerNoticesMuted, b: CustomerNoticesMuted): boolean {
  if (a === "all" || b === "all") return a === b;
  return a.length === b.length && a.every((k) => b.includes(k));
}

/**
 * The translation key and label of where a ticket's customer emails were last set, as a past fact:
 * the last change on the ticket (which may have been about another kind), the mailbox when the
 * ticket was created, or a rule. Null when the server does not say (it tells only the team).
 */
export function customerNoticesOrigin(setBy: CustomerNoticesSetBy | null | undefined): { key: string; label: string | null } | null {
  if (!setBy) return null;
  const label = setBy.label?.trim() || null;
  switch (setBy.by) {
    case "mailbox": return { key: label ? "ticketDetail.customerEmails.setBy.mailbox" : "ticketDetail.customerEmails.setBy.mailboxUnnamed", label };
    case "rule": return { key: label ? "ticketDetail.customerEmails.setBy.rule" : "ticketDetail.customerEmails.setBy.ruleUnnamed", label };
    case "agent": return { key: label ? "ticketDetail.customerEmails.setBy.agent" : "ticketDetail.customerEmails.setBy.agentUnnamed", label };
    case "import": return { key: "ticketDetail.customerEmails.setBy.import", label: null };
    case "automatic-sender": return { key: "ticketDetail.customerEmails.setBy.automaticSender", label: null };
    default: return null;
  }
}

/** The origin line written out, or null. */
export function customerNoticesOriginText(setBy: CustomerNoticesSetBy | null | undefined, t: (key: any) => string): string | null {
  const origin = customerNoticesOrigin(setBy);
  return origin ? t(origin.key).replace("{label}", origin.label ?? "") : null;
}

/**
 * Whether a reply written now will not be emailed to the customer, for the reply box, with where
 * that was last set when known. It does not say who turned replies off: the last change on the
 * ticket may have been about another kind.
 */
export function replyNotEmailedReason(notices: CustomerNotices | null | undefined): { setBy: CustomerNoticesSetBy | null } | null {
  if (!notices || !(isNoticeMuted(notices, "reply") || notices.mutedChannels?.includes("email"))) return null;
  return { setBy: notices.setBy ?? null };
}
