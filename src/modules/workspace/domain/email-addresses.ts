import { fromPreview, sendModeOf } from "./mailbox-sending";
import { isValidAlias } from "./mailbox-alias";
import { isValidEmail } from "@modules/shared/domain/is-valid-email";
import { CUSTOMER_NOTICE_KINDS, mutedKinds, sendsNothing, type CustomerNoticeKind, type CustomerNotices } from "@modules/shared/domain/customer-notices";
import { readFromInstant, type CustomReadFrom, type ReadFromOption } from "./mailbox-read-from";
import { sentCopyOffered } from "./mailbox-sent-copy";
import { mailErrorText, type MailErrorText } from "./mail-error-text";
import type { TranslationKey } from "@modules/app/i18n/translations";

/** What the cards of the Email addresses page read from a mailbox. */
export interface AddressSummarySource {
  address: string;
  isActive: boolean;
  lastSyncAt?: string | null;
  lastError?: string | null;
  pollInterval?: number | null;
  addressMode?: string | null;
  customerNotices?: CustomerNotices | null;
  /** The moment below which it never reads; null or missing: everything in its folder */
  readFrom?: string | null;
  sendMode?: string | null;
  /** The address it sends as when not its own */
  fromAddress?: string | null;
  smtpHost?: string | null;
  smtpUser?: string | null;
  hasSmtpPassword?: boolean;
  imapHost?: string | null;
  lastSendError?: string | null;
  lastSendErrorAt?: string | null;
  /** Saves a copy of what it sends in its Sent folder; older servers send nothing (off) */
  saveSentCopy?: boolean;
  /** The last copy that could not be saved in Sent, until one is */
  lastSentCopyError?: string | null;
  lastSentCopyErrorAt?: string | null;
}

/** How often a new mailbox is checked, in seconds: the interval most mail servers are comfortable with. */
export const DEFAULT_POLL_INTERVAL = 300;

/** Below this, in seconds, checking is not recommended: some servers limit or block frequent connections. */
export const FREQUENT_POLL_BELOW = 120;

/** The interval a saved mailbox is checked at: one saved without any counts as the default. */
export function savedPollInterval(saved: number | null | undefined): number {
  return saved && saved > 0 ? saved : DEFAULT_POLL_INTERVAL;
}

/**
 * The interval to send when editing: only a changed one. An interval saved before the current
 * limits (say 10 seconds) must not block every other edit, so leaving it as it is sends nothing.
 */
export function pollIntervalToSend(chosen: number, saved: number | null | undefined): { pollInterval?: number } {
  return chosen === savedPollInterval(saved) ? {} : { pollInterval: chosen };
}

/** Whether saving offers to apply the new customer emails to the mailbox's open tickets too. */
export function offersApplyToOpenTickets(customerNoticesChanged: boolean, openTicketCount: number | null | undefined): boolean {
  return customerNoticesChanged && (openTicketCount ?? 0) > 0;
}

/** Whether to show the note about checking too often under the interval (also for one saved before). */
export function pollTooFrequent(seconds: number | null | undefined): boolean {
  return !!seconds && seconds > 0 && seconds < FREQUENT_POLL_BELOW;
}

/** How often a mailbox is checked, for "Checking every …": seconds below a minute, else whole minutes. */
export function pollEvery(seconds: number | null | undefined): { unit: "seconds" | "minutes"; n: number } {
  const s = seconds && seconds > 0 ? seconds : DEFAULT_POLL_INTERVAL;
  return s < 60 || s % 60 !== 0 ? { unit: "seconds", n: s } : { unit: "minutes", n: s / 60 };
}

/** The intervals "Check every" offers, in seconds; a saved one outside them is kept and shown too. */
export function pollIntervalOptions(saved: number | null | undefined): number[] {
  const base = [30, 60, 120, 300, 600, 900, 1800];
  return saved && saved > 0 && !base.includes(saved) ? [...base, saved].sort((a, b) => a - b) : base;
}

/** An interval as "Check every" names it: "30 seconds", "1 minute", "5 minutes". */
export function pollEveryText(seconds: number, t: (key: TranslationKey) => string): string {
  const every = pollEvery(seconds);
  if (every.unit === "seconds") return t("emailAddresses.everyOption.seconds").replace("{n}", String(every.n));
  return every.n === 1 ? t("emailAddresses.everyOption.minute") : t("emailAddresses.everyOption.minutes").replace("{n}", String(every.n));
}

/** The folder a mailbox is read from unless another is chosen (also when the field is left empty). */
export const DEFAULT_IMAP_FOLDER = "INBOX";

/** What Inbound's "Advanced" section holds. */
export interface InboundAdvanced {
  imapFolder: string;
  pollInterval: number;
  postProcessAction: string;
}

/** Whether anything in "Advanced" is not the default (INBOX, every 5 minutes, do nothing): then it opens by itself. */
export function inboundAdvancedChanged(v: InboundAdvanced): boolean {
  return (v.imapFolder.trim() || DEFAULT_IMAP_FOLDER) !== DEFAULT_IMAP_FOLDER
    || v.pollInterval !== DEFAULT_POLL_INTERVAL
    || v.postProcessAction !== "none";
}

/** The line "Advanced" shows while collapsed: "INBOX · every 5 minutes · Do nothing". */
export function inboundAdvancedSummary(v: InboundAdvanced, t: (key: TranslationKey) => string): string {
  return [
    v.imapFolder.trim() || DEFAULT_IMAP_FOLDER,
    t("emailAddresses.advanced.every").replace("{every}", pollEveryText(v.pollInterval || DEFAULT_POLL_INTERVAL, t)),
    t(`mailbox.postProcess.${v.postProcessAction}` as TranslationKey),
  ].join(" · ");
}

export type ReceiveState = "paused" | "error" | "checking" | "waiting";

/** The Receive half's first line: paused, failing, checking, or not checked yet. */
export function receiveState(m: AddressSummarySource): ReceiveState {
  if (!m.isActive) return "paused";
  if (m.lastError) return "error";
  return m.lastSyncAt ? "checking" : "waiting";
}

export type ReplyState =
  /** The last email through its sender could not go out: shown until one does */
  | "failed"
  /** Replies as the workspace sender, and the workspace has none: nothing goes out */
  | "noDefaultSender"
  /** Replies with its own account, whose server is not set up (left so when its old way of sending went): nothing goes out */
  | "noOwnServer"
  | "ownServer"
  | "defaultSender";

/**
 * The Reply half's state. A failure wins: its email was not sent from another address, so it
 * must be seen without opening anything; a workspace server that is missing comes next.
 */
export function replyState(m: AddressSummarySource, hasDefaultSender: boolean): ReplyState {
  const mode = sendModeOf(m.sendMode);
  if (m.lastSendError && mode !== "workspace") return "failed";
  if (mode === "own-smtp") return m.smtpHost?.trim() ? "ownServer" : "noOwnServer";
  // A mailbox never sends as the installation: without the workspace's own sender it sends nothing
  return hasDefaultSender ? "defaultSender" : "noDefaultSender";
}

/**
 * The error of the last copy that could not be saved in Sent, for the amber line on the card: only
 * while copies are saved and still offered (it sends, as the mailbox), else it is nothing to fix.
 */
export function sentCopyFailure(m: AddressSummarySource): string | null {
  if (!m.lastSentCopyError || !m.saveSentCopy) return null;
  return sentCopyOffered(m.sendMode, sendsNothing(m.customerNotices), !!m.fromAddress) ? m.lastSentCopyError : null;
}

/** An error as a card shows it: its first 100 characters. */
export function shortError(error: string): string {
  return error.length > 100 ? `${error.slice(0, 100)}…` : error;
}

/**
 * The card's amber line "Copy to Sent failed: {error}" in plain words, with the server's text as its
 * detail when it could be explained, or null when there is nothing to fix. The copy goes through IMAP.
 */
export function sentCopyFailedLine(m: AddressSummarySource, t: (key: TranslationKey) => string): MailErrorText | null {
  const error = sentCopyFailure(m);
  if (!error) return null;
  const plain = mailErrorText(error, "imap", t);
  return {
    text: t("emailAddresses.tx.sentCopyFailed").replace("{error}", shortError(plain.text)),
    detail: plain.detail ? shortError(plain.detail) : null,
  };
}

/**
 * The background of the workspace sender's box on the list: green only while it sends through a server
 * of its own; neutral while the installation's email service sends for it; amber when nothing is sent.
 */
export function defaultSenderTone(view: DefaultSenderView): "ok" | "neutral" | "warning" {
  if (view.kind === "own") return "ok";
  return view.kind === "installation" ? "neutral" : "warning";
}

/** Whether a mailbox sending with its own server signs in with its receiving account. */
export function sendsWithReceivingAccount(m: AddressSummarySource): boolean {
  return !m.smtpUser?.trim() && !m.hasSmtpPassword;
}

/** The default sender as customers see it: `Name <address>`, the address being the From or the login. */
export function defaultSenderFrom(sender: { fromName?: string | null; fromEmail?: string | null; smtpFrom?: string | null; smtpUser?: string | null } | null): string | null {
  if (!sender) return null;
  const address = sender.fromEmail || sender.smtpFrom || sender.smtpUser || "";
  const name = sender.fromName?.trim();
  return name ? `${name} <${address}>` : address;
}

/** The From while it is being typed: `Name <address>`, either one alone, or empty while both are. */
export function fromPreviewOrEmpty(name: string, address: string): string {
  const n = name.trim();
  const a = address.trim();
  if (n && a) return `${n} <${a}>`;
  return a || n;
}

/**
 * Who sends for the default sender, from one source for the list's row and the Reply tab's card:
 * the workspace's own server, the installation's email service (with its address when known), or
 * nobody, when the installation has no email service either: then nothing is sent at all.
 */
export type DefaultSenderView =
  /** `mailbox`: the address of the mailbox it sends as, with that mailbox's server (`host`); absent: a server of its own */
  | { kind: "own"; from: string; host: string; mailbox?: string }
  | { kind: "installation"; from: string | null }
  | { kind: "none" };

/** The mailbox the workspace sender sends as, as the sender reads it back. */
export interface SenderMailboxSource {
  address: string;
  fromName?: string | null;
  /** The address it sends as when not its own */
  fromAddress?: string | null;
  smtpHost?: string | null;
}

export function defaultSenderView(
  sender: { fromName?: string | null; fromEmail?: string | null; smtpFrom?: string | null; smtpUser?: string | null; smtpHost: string; mailbox?: SenderMailboxSource | null } | null | undefined,
  installation: { emailConfigured?: boolean; systemEmailFrom?: string | null },
): DefaultSenderView {
  // One of the mailboxes: its name and address, through its server
  if (sender?.mailbox) return { kind: "own", from: fromPreview(sender.mailbox.fromName, sender.mailbox.fromAddress || sender.mailbox.address), host: sender.mailbox.smtpHost ?? "", mailbox: sender.mailbox.address };
  // A sender with no server (linked to a mailbox that is gone) sends nothing: the installation does
  if (sender && sender.smtpHost?.trim()) return { kind: "own", from: defaultSenderFrom(sender) ?? "", host: sender.smtpHost };
  if (installation.emailConfigured) return { kind: "installation", from: installation.systemEmailFrom?.trim() || null };
  return { kind: "none" };
}

/** What the workspace sender's form reads from a mailbox to offer it. */
export interface SenderMailboxCandidate {
  id: string;
  address: string;
  fromName?: string | null;
  sendMode?: string | null;
  smtpHost?: string | null;
  smtpPort?: number | null;
}

/**
 * The mailboxes the workspace sender can be: the ones that send with their own server. One that
 * replies through the workspace sender never is: the sender would send through itself.
 */
export function senderEligibleMailboxes<T extends SenderMailboxCandidate>(mailboxes: T[]): T[] {
  return mailboxes.filter((m) => sendModeOf(m.sendMode) === "own-smtp" && !!m.smtpHost?.trim() && !!m.smtpPort);
}

/** A mailbox as the sender's list names it: "Name <address>", or the address alone. */
export function senderMailboxLabel(m: Pick<SenderMailboxCandidate, "address" | "fromName">): string {
  return fromPreview(m.fromName, m.address);
}

/** Where the workspace sender sends from: one of the mailboxes, or a server of its own. */
export type SenderSource = "mailbox" | "own";

/**
 * The choice the sender's form opens with: as saved (a mailbox while it is linked to one that can
 * still be chosen); a new sender, the first mailbox that can be it, else a server of its own.
 */
export function initialSenderChoice(
  sender: { mailboxId?: string | null; smtpHost?: string | null } | null | undefined,
  eligible: Pick<SenderMailboxCandidate, "id">[],
): { source: SenderSource; mailboxId: string | null } {
  const linked = sender?.mailboxId ? eligible.find((m) => m.id === sender.mailboxId) : undefined;
  if (linked) return { source: "mailbox", mailboxId: linked.id };
  const first = eligible[0]?.id ?? null;
  // A saved server of its own stays the choice; with none saved, a mailbox when there is one
  if (sender?.smtpHost?.trim()) return { source: "own", mailboxId: first };
  return first ? { source: "mailbox", mailboxId: first } : { source: "own", mailboxId: null };
}

/** Whether the mailbox is the one the workspace sender sends as: its deletion keeps a copy of its server. */
export function isWorkspaceSenderMailbox(sender: { mailboxId?: string | null } | null | undefined, mailboxId: string): boolean {
  return !!sender?.mailboxId && sender.mailboxId === mailboxId;
}

/** Why an alias cannot be added: not an address, the mailbox's own address, or already listed. */
export type AliasProblem = "invalid" | "own" | "duplicate" | "taken";

/**
 * Checks an alias before it joins the list, so the reason is shown next to the input instead of the
 * alias silently not appearing. Case does not matter, as mail servers ignore it. Empty is no problem:
 * there is nothing to add.
 */
export function aliasProblem(alias: string, mainAddress: string, aliases: string[], takenBy: (alias: string) => string | null = () => null): AliasProblem | null {
  const value = alias.trim().toLowerCase();
  if (!value) return null;
  if (!isValidAlias(value)) return "invalid";
  if (value === mainAddress.trim().toLowerCase()) return "own";
  if (aliases.some((a) => a.toLowerCase() === value)) return "duplicate";
  // The same wildcard on another mailbox reading this inbox: nothing could say which one gets the email
  if (takenBy(value)) return "taken";
  return null;
}

/**
 * The aliases to save: the listed ones plus the one still typed in the input when it is a new valid
 * address, so a forgotten "Add" does not lose it. Typed text that is a repeat or the own address adds
 * nothing; one that is not an address is left to the caller to block saving.
 */
export function aliasesToSave(aliases: string[], pending: string, mainAddress: string): string[] {
  const value = pending.trim().toLowerCase();
  return value && aliasProblem(value, mainAddress, aliases) === null ? [...aliases, value] : aliases;
}

/**
 * The card's line about the emails its customers receive: nothing at all, everything but some
 * kinds, or no line when every kind is sent.
 */
export type CustomersLine = { kind: "nothing" } | { kind: "without"; kinds: CustomerNoticeKind[] } | null;

export function customersLine(m: Pick<AddressSummarySource, "customerNotices">): CustomersLine {
  if (sendsNothing(m.customerNotices)) return { kind: "nothing" };
  const kinds = mutedKinds(m.customerNotices);
  return kinds.length ? { kind: "without", kinds } : null;
}

/** The card's line about the moment it reads from: only when one is set (none reads all its folder). */
export function readFromLine(m: Pick<AddressSummarySource, "readFrom">): string | null {
  return m.readFrom || null;
}

type Translate = (key: TranslationKey) => string;

/** "a, b and c", with the language's "and" (its key holds the spaces around it). */
export function joinList(items: string[], and: string): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")}${and}${items[items.length - 1]}`;
}

/** The kinds as the summaries list them, in their order. */
export function noticeList(kinds: CustomerNoticeKind[], t: Translate): string {
  const ordered = CUSTOMER_NOTICE_KINDS.filter((k) => kinds.includes(k));
  return joinList(ordered.map((k) => t(`customerNotices.short.${k}` as TranslationKey)), t("emailAddresses.summary.and"));
}

export interface MailboxSummaryInput {
  address: string;
  withAliases: boolean;
  /** The folder it reads, named as the card's filter is: empty or missing is INBOX */
  folder?: string;
  readFrom: ReadFromOption;
  /** The instant chosen, for "From a date…" and to say a kept moment */
  readFromInstant?: string | null;
  /** Adding: it is created paused */
  startPaused: boolean;
  /** Editing: it is paused now (saving does not resume it) */
  isPaused?: boolean;
  customerNotices: CustomerNotices;
  /** Who customers see on replies; null when replies are not emailed (no outbound at all) */
  replyFrom: string | null;
  /** A complete connection of its own is saved or typed (see completeOwnOutbound): said while it is not used */
  outboundComplete?: boolean;
  /** A copy of what it sends is saved in Sent (see sentCopySummary): in that folder, or the one detected (null); missing: no copy */
  sentCopy?: { folder: string | null } | null;
}

/** The summary's blocks, one per step it describes, each a few plain sentences. */
export type MailboxSummaryBlocks = Record<"inbound" | "outbound" | "triggers", string[]>;

/**
 * The plain-language summary of a mailbox, on the Review step: what it reads (Inbound), where
 * customer emails come from or that none are sent (Outbound) and which events send one
 * (Triggers), e.g. "Reads the INBOX folder; emails addressed to abuse@… that arrive from now on
 * become tickets." (the folder and the filter as the card says them) / "Replies from abuse@…." /
 * "Sends customers every email.". While nothing is sent, Outbound says so (and that a complete
 * connection is kept unused) and Triggers that no email is sent.
 */
export function mailboxSummaryBlocks(s: MailboxSummaryInput, t: Translate, formatDate: (iso: string) => string): MailboxSummaryBlocks {
  const address = s.withAliases
    ? t("emailAddresses.summary.addressAndAliases").replace("{address}", s.address || t("emailAddresses.thisAddress"))
    : s.address || t("emailAddresses.thisAddress");
  // A kept moment reads like the date it is, or like everything when there is none
  const option: ReadFromOption = s.readFrom === "keep" ? (s.readFromInstant ? "custom" : "everything") : s.readFrom;
  const folder = s.folder?.trim() || DEFAULT_IMAP_FOLDER;
  const read = (option === "custom" && !s.readFromInstant
    ? t("emailAddresses.summary.read.customMissing")
    : t(`emailAddresses.summary.read.${option}` as TranslationKey).replace("{date}", s.readFromInstant ? formatDate(s.readFromInstant) : ""))
    .replace("{folder}", folder)
    .replace("{address}", address);
  const inbound = [read];
  if (s.startPaused) inbound.push(t("emailAddresses.summary.paused"));
  else if (s.isPaused) inbound.push(t("emailAddresses.summary.isPaused"));
  const line = customersLine({ customerNotices: s.customerNotices });
  if (line?.kind === "nothing") {
    const outbound = [t("emailAddresses.tx.sendsNothing")];
    if (s.outboundComplete) outbound.push(t("emailAddresses.summary.outboundUnused"));
    return { inbound, outbound, triggers: [t("emailAddresses.summary.triggers.none")] };
  }
  const outbound = [s.replyFrom ? t("emailAddresses.summary.replies.from").replace("{from}", s.replyFrom) : t("emailAddresses.summary.replies.none")];
  if (s.sentCopy) {
    outbound.push(s.sentCopy.folder
      ? t("emailAddresses.summary.sentCopy.folder").replace("{folder}", s.sentCopy.folder)
      : t("emailAddresses.summary.sentCopy.detected"));
  }
  const triggers = triggersSummaryLine(s.customerNotices);
  return {
    inbound,
    outbound,
    triggers: [
      triggers.kind === "everything" ? t("emailAddresses.summary.customers.everything")
        : triggers.kind === "only"
          ? t("emailAddresses.summary.customers.only").replace("{list}", joinList(triggers.kinds.map((k) => t(`emailAddresses.summary.only.${k}`)), t("emailAddresses.summary.and")))
          : t("emailAddresses.summary.customers.without").replace("{list}", noticeList(triggers.kinds, t)),
    ],
  };
}

/** Up to this many kinds sent, the review lists them ("only when: …") instead of the longer list left out. */
export const SUMMARY_ONLY_UP_TO = 2;

/**
 * What the review's Triggers block says while something is sent: every email, only the few kinds
 * sent (so it never reads backwards as "everything but" four of five), or everything but the kinds left out.
 */
export type TriggersSummaryLine =
  | { kind: "everything" }
  | { kind: "only"; kinds: CustomerNoticeKind[] }
  | { kind: "without"; kinds: CustomerNoticeKind[] };

export function triggersSummaryLine(notices: CustomerNotices): TriggersSummaryLine {
  const muted = mutedKinds(notices);
  if (muted.length === 0) return { kind: "everything" };
  const sent = CUSTOMER_NOTICE_KINDS.filter((k) => !muted.includes(k));
  return sent.length <= SUMMARY_ONLY_UP_TO ? { kind: "only", kinds: sent } : { kind: "without", kinds: muted };
}

/**
 * The moment the summary names: the date typed for "From a date…" (none while it is not a valid
 * past one), the saved moment when it is kept, nothing for the other options, which say their own.
 */
export function summaryReadInstant(option: ReadFromOption, custom: CustomReadFrom, saved: string | null | undefined, now: Date): string | null {
  if (option === "custom") return readFromInstant("custom", now, { custom }) ?? null;
  if (option === "keep") return saved ?? null;
  return null;
}

/**
 * Who customers see on a mailbox's replies, for the summary; null when nothing would go out: it
 * replies as the workspace sender and the workspace has none (a mailbox never sends as the installation).
 */
export function summaryReplyFrom(sending: { sendMode: string; fromName: string; fromAddress?: string }, address: string, view: DefaultSenderView, emptyAddress = "…"): string | null {
  if (sending.sendMode !== "workspace") return fromPreview(sending.fromName, sending.fromAddress?.trim().toLowerCase() || address, emptyAddress);
  return view.kind === "own" ? view.from : null;
}

/** How many mailboxes reply as the workspace sender: "Used by n mailboxes" on its card. */
export function mailboxesUsingDefaultSender(mailboxes: Pick<AddressSummarySource, "sendMode">[]): number {
  return mailboxes.filter((m) => sendModeOf(m.sendMode) !== "own-smtp").length;
}

/** The translation key of "Used by n mailboxes", by number. */
export function usedByKey(n: number): "emailAddresses.default.usedByNone" | "emailAddresses.default.usedByOne" | "emailAddresses.default.usedByMany" {
  return n === 0 ? "emailAddresses.default.usedByNone" : n === 1 ? "emailAddresses.default.usedByOne" : "emailAddresses.default.usedByMany";
}

/**
 * Whether the Outbound half of a card leads with "Sends nothing to customers" (grey) instead of
 * where replies come from: every customer email is off, so nothing goes out whatever the server.
 */
export function outboundSendsNothing(m: Pick<AddressSummarySource, "customerNotices">): boolean {
  return customersLine(m)?.kind === "nothing";
}
