import { CUSTOMER_NOTICE_KINDS, type CustomerNoticeKind, type CustomerNoticesMuted } from "@modules/shared/domain/customer-notices";

/**
 * The emails chosen, with sending nothing written one way only: every kind off is "all", so
 * unticking the last trigger is the same as turning Outbound's switch off.
 */
export function normalizeMuted(muted: CustomerNoticesMuted): CustomerNoticesMuted {
  if (muted === "all") return "all";
  return CUSTOMER_NOTICE_KINDS.every((k) => muted.includes(k)) ? "all" : muted;
}

/** The list Outbound's switch brings back when turned on: the last one chosen, kept while it sends something. */
export function rememberedList(previous: CustomerNoticeKind[], muted: CustomerNoticesMuted): CustomerNoticeKind[] {
  return muted === "all" ? previous : muted;
}

/** Outbound's switch: off sends nothing; on brings back the list chosen before (everything when there was none). */
export function switchSending(on: boolean, remembered: CustomerNoticeKind[]): CustomerNoticesMuted {
  return on ? remembered : "all";
}

/** How a mailbox's tickets get their emails out (the backend's `sendMode`). */
export type MailboxSendMode = "workspace" | "own-smtp";

/** In the order the Reply tab offers them: the one that works with any server first. */
export const MAILBOX_SEND_MODES: readonly MailboxSendMode[] = ["own-smtp", "workspace"];

/** The sending settings of a mailbox as the backend returns them. */
export interface SavedSending {
  sendMode?: string | null;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  hasSmtpPassword?: boolean;
  smtpPasswordUnreadable?: boolean;
  smtpEncryption?: string | null;
  fromName?: string | null;
  /** The address it sends as when not its own; null: its own */
  fromAddress?: string | null;
  /** With aliases, reply from the alias the customer wrote to (on unless turned off) */
  replyFromAlias?: boolean;
  /** The IMAP account it was saved with: an empty SMTP user means this one */
  imapHost?: string | null;
  imapUser?: string | null;
}

/** The sending settings as the form holds them, typed text included. */
export interface SendingForm {
  sendMode: MailboxSendMode;
  smtpHost: string;
  smtpPort: string;
  smtpEncryption: string;
  /** Sign in to send with the receiving account (its user and password): only on the IMAP server */
  sameAccount: boolean;
  smtpUser: string;
  smtpPass: string;
  fromName: string;
  /** The address customers see when it is not this one (a noreply…); empty: this one */
  fromAddress: string;
  replyFromAlias: boolean;
  /** The IMAP account as it is in the form now */
  imapHost: string;
  imapUser: string;
}

const norm = (value?: string | null) => (value ?? "").replace(/\s+/g, "").toLowerCase();

/** A mode the form knows; anything else (an older or newer backend) reads as the default. */
export function sendModeOf(value?: string | null): MailboxSendMode {
  return (MAILBOX_SEND_MODES as readonly string[]).includes(value ?? "") ? (value as MailboxSendMode) : "workspace";
}

/** Whether replies carry the mailbox's own address as From, so a sender name and SPF/DKIM matter. */
export function sendsAsItself(mode?: string | null): boolean {
  return sendModeOf(mode) !== "workspace";
}

/** The same mail server, whatever the case and stray spaces; an empty name matches nothing. */
export function sameMailServer(a?: string | null, b?: string | null): boolean {
  return !!norm(a) && norm(a) === norm(b);
}

/**
 * Whether the receiving account can sign in to the SMTP server: the backend only reuses the IMAP
 * password on the same server, so a password never goes to a host it was not given for.
 */
export function imapPasswordReusable(smtpHost?: string | null, imapHost?: string | null): boolean {
  return sameMailServer(smtpHost, imapHost);
}

/** What the replies' From will read: `Abuse desk <abuse@example.com>`, or the bare address; `empty` stands in while there is no address yet. */
export function fromPreview(fromName: string | null | undefined, address: string, empty = "…"): string {
  const name = (fromName ?? "").trim();
  const email = address.trim() || empty;
  return name ? `${name} <${email}>` : email;
}

export function isValidPort(port: string): boolean {
  return /^\d+$/.test(port.trim()) && Number(port) >= 1 && Number(port) <= 65535;
}

/**
 * Whether a saved mailbox signs in to send with its receiving account: its own server, no user of
 * its own (or the IMAP one) and no password of its own. A mailbox not sending with its own server
 * yet starts with it ticked, the common case.
 */
export function usesSameAccount(saved: SavedSending | null | undefined): boolean {
  if (!saved || sendModeOf(saved.sendMode) !== "own-smtp") return true;
  const ownUser = saved.smtpUser?.trim();
  return (!ownUser || sameMailServer(ownUser, saved.imapUser)) && !saved.hasSmtpPassword;
}

/**
 * The form as it opens. A new address replies as itself with the receiving account (works with
 * servers that only let an account send as itself, needs no default sender); an existing one
 * shows what it saved. The outgoing server starts as the incoming one.
 */
export function initialSendingForm(saved: (SavedSending & { id?: string }) | null | undefined, imap: { host: string; user: string }): SendingForm {
  const sameAccount = usesSameAccount(saved);
  return {
    sendMode: saved ? sendModeOf(saved.sendMode) : "own-smtp",
    smtpHost: saved?.smtpHost ?? imap.host,
    smtpPort: String(saved?.smtpPort ?? 587),
    smtpEncryption: saved?.smtpEncryption ?? "tls",
    sameAccount,
    smtpUser: sameAccount ? "" : saved?.smtpUser ?? "",
    smtpPass: "",
    fromName: saved?.fromName ?? "",
    fromAddress: saved?.fromAddress ?? "",
    replyFromAlias: saved?.replyFromAlias ?? true,
    imapHost: imap.host,
    imapUser: imap.user,
  };
}

/**
 * Where the SMTP password comes from with the form as it is:
 * - `imap`: the receiving account's, on the same server only;
 * - `typed`: the one in the field;
 * - `saved`: the saved SMTP password, which only goes to the server and user it was saved for;
 * - `missing`: none of those, so it has to be typed.
 */
export type SmtpPasswordSource = "typed" | "saved" | "imap" | "missing";

export function smtpPasswordSource(saved: SavedSending | null | undefined, form: SendingForm): SmtpPasswordSource {
  if (form.sameAccount) return imapPasswordReusable(form.smtpHost, form.imapHost) ? "imap" : "missing";
  if (form.smtpPass) return "typed";
  const savedUser = saved?.smtpUser?.trim() || saved?.imapUser;
  const savedApplies = !!saved?.hasSmtpPassword && !saved.smtpPasswordUnreadable
    && sameMailServer(saved.smtpHost, form.smtpHost) && sameMailServer(savedUser, form.smtpUser);
  return savedApplies ? "saved" : "missing";
}

/** Text to a nullable column: blank means unset. */
const textOrNull = (value: string) => value.trim() || null;

export interface SendingPatch {
  sendMode?: MailboxSendMode;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpPass?: string;
  smtpEncryption?: string;
  fromName?: string | null;
  fromAddress?: string | null;
  replyFromAlias?: boolean;
}

/**
 * The sending fields of a PATCH: only what changed, so saving other settings never rewrites them.
 * The SMTP fields only count with its own server and the name only where the From is the
 * mailbox's. With the receiving account the user goes as null and the password as "" (the backend
 * then signs in with the IMAP account); a separate password goes only when typed.
 */
export function buildSendingPatch(saved: SavedSending | null | undefined, form: SendingForm): SendingPatch {
  const patch: SendingPatch = {};
  if (form.sendMode !== sendModeOf(saved?.sendMode)) patch.sendMode = form.sendMode;

  if (form.sendMode === "own-smtp") {
    const host = textOrNull(form.smtpHost);
    if (host !== (saved?.smtpHost ?? null)) patch.smtpHost = host;
    const port = form.smtpPort.trim() ? Number(form.smtpPort) : null;
    if (port !== (saved?.smtpPort ?? null)) patch.smtpPort = port;
    // Switching to its own server states the encryption even when it is the default the form shows
    if (patch.sendMode || form.smtpEncryption !== (saved?.smtpEncryption ?? "tls")) patch.smtpEncryption = form.smtpEncryption;

    if (form.sameAccount) {
      if ((saved?.smtpUser ?? null) !== null) patch.smtpUser = null;
      const changed = patch.sendMode !== undefined || patch.smtpHost !== undefined || patch.smtpUser !== undefined;
      if (saved?.hasSmtpPassword || changed) patch.smtpPass = "";
    } else {
      const user = textOrNull(form.smtpUser);
      if (user !== (saved?.smtpUser ?? null)) patch.smtpUser = user;
      if (form.smtpPass) patch.smtpPass = form.smtpPass;
    }
    // The address it sends as goes with its own server; the backend keeps its own address as none
    const fromAddress = textOrNull(form.fromAddress)?.toLowerCase() ?? null;
    if (fromAddress !== (saved?.fromAddress ?? null)) patch.fromAddress = fromAddress;
  }

  if (sendsAsItself(form.sendMode)) {
    const name = textOrNull(form.fromName);
    if (name !== (saved?.fromName ?? null)) patch.fromName = name;
    if (form.replyFromAlias !== (saved?.replyFromAlias ?? true)) patch.replyFromAlias = form.replyFromAlias;
  }
  return patch;
}

export interface TestSenderBody {
  mailboxId?: string;
  sendMode: MailboxSendMode;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpEncryption?: string;
  imapHost?: string;
  imapUser?: string;
}

/**
 * The body of a sending test, with the same password rules as saving: omitted means the saved SMTP
 * password, "" the saved IMAP password. An IMAP password typed in the form is not saved yet, so it
 * goes itself; with the receiving account the user named is the IMAP one, never a saved SMTP user.
 */
export function buildTestSenderBody(saved: SavedSending | null | undefined, form: SendingForm, opts: { mailboxId?: string; imapPass: string }): TestSenderBody {
  const body: TestSenderBody = { sendMode: form.sendMode, ...(opts.mailboxId ? { mailboxId: opts.mailboxId } : {}) };
  if (form.sendMode !== "own-smtp") return body;

  body.smtpHost = form.smtpHost.trim();
  body.smtpPort = Number(form.smtpPort) || undefined;
  body.smtpEncryption = form.smtpEncryption;
  body.imapHost = form.imapHost.trim();
  body.imapUser = form.imapUser.trim();
  body.smtpUser = form.sameAccount ? form.imapUser.trim() : form.smtpUser.trim();

  const source = smtpPasswordSource(saved, form);
  if (source === "typed") body.smtpPass = form.smtpPass;
  else if (source === "imap") body.smtpPass = opts.imapPass || "";
  return body;
}

/**
 * The ways of replying not offered for lack of a workspace sender: replying as it needs one of the
 * workspace's own (a mailbox never sends as the installation). The one chosen now and the one an
 * existing mailbox was saved with stay selectable, so a mailbox already set to one is never locked
 * out of it silently (it shows its own warning instead).
 */
export function unavailableSendModes(
  sender: "own" | "installation" | "none",
  current: MailboxSendMode,
  saved: { sendMode?: string | null } | null | undefined,
): MailboxSendMode[] {
  const needsSender = (m: MailboxSendMode) => m === "workspace" && sender !== "own";
  return MAILBOX_SEND_MODES.filter((m) => needsSender(m) && m !== current && !(saved && sendModeOf(saved.sendMode) === m));
}

/** A field of the outgoing server that is missing or wrong, said next to it. */
export type SendingProblem =
  | { field: "smtpHost" | "smtpUser" | "smtpPass"; code: "required" }
  | { field: "smtpPort"; code: "invalid" }
  | { field: "sameAccount"; code: "otherServer" };

/**
 * Everything the outgoing server misses, each on its field and all at once (sendingBlocker only says
 * whether there is anything). Only a mailbox sending through its own server has these fields.
 */
export function sendingProblems(saved: SavedSending | null | undefined, form: SendingForm): SendingProblem[] {
  if (form.sendMode !== "own-smtp") return [];
  const problems: SendingProblem[] = [];
  if (!form.smtpHost.trim()) problems.push({ field: "smtpHost", code: "required" });
  if (!isValidPort(form.smtpPort)) problems.push({ field: "smtpPort", code: "invalid" });
  if (form.sameAccount) {
    if (form.smtpHost.trim() && !imapPasswordReusable(form.smtpHost, form.imapHost)) problems.push({ field: "sameAccount", code: "otherServer" });
    return problems;
  }
  if (!form.smtpUser.trim()) problems.push({ field: "smtpUser", code: "required" });
  if (smtpPasswordSource(saved, form) === "missing") problems.push({ field: "smtpPass", code: "required" });
  return problems;
}

/**
 * Whether saving needs a passing "Test sending" first, as Inbound needs its connection test: only for
 * a mailbox that sends through its own server (the workspace sender's was tested when it was set up),
 * never while it sends nothing. Adding, always; editing, only once the way it signs in changed: the
 * server, port, encryption, account or password, or with the receiving account, the Inbound one.
 */
export function sendTestRequired(initial: SendingForm, form: SendingForm, opts: { adding: boolean; unused: boolean; imapPassTyped: boolean }): boolean {
  if (opts.unused || form.sendMode !== "own-smtp") return false;
  if (opts.adding) return true;
  const keys: (keyof SendingForm)[] = ["sendMode", "smtpHost", "smtpPort", "smtpEncryption", "sameAccount", "smtpUser", "smtpPass"];
  if (keys.some((k) => initial[k] !== form[k])) return true;
  return form.sameAccount && (opts.imapPassTyped || !sameMailServer(initial.imapHost, form.imapHost) || initial.imapUser.trim() !== form.imapUser.trim());
}

/** What keeps the Reply settings from being saved or tested, or null when they are complete. */
export type SendingBlocker = "server" | "sameAccountServer" | "user" | "password";

export function sendingBlocker(saved: SavedSending | null | undefined, form: SendingForm): SendingBlocker | null {
  if (form.sendMode !== "own-smtp") return null;
  if (!form.smtpHost.trim() || !isValidPort(form.smtpPort)) return "server";
  if (form.sameAccount) return imapPasswordReusable(form.smtpHost, form.imapHost) ? null : "sameAccountServer";
  if (!form.smtpUser.trim()) return "user";
  return smtpPasswordSource(saved, form) === "missing" ? "password" : null;
}

/**
 * A change of the outgoing server: the receiving account cannot follow it to another server, so
 * the box is unticked and the form asks for an account of its own (`dropped` says why).
 */
export function changeSmtpHost(form: SendingForm, smtpHost: string): { form: SendingForm; dropped: boolean } {
  const dropped = form.sameAccount && !imapPasswordReusable(smtpHost, form.imapHost);
  return { form: { ...form, smtpHost, sameAccount: dropped ? false : form.sameAccount }, dropped };
}

/**
 * Whether the sending form differs from how it opened, field by field as shown (the IMAP account it
 * follows aside). Unticking "same account" with nothing typed yet sends nothing, but it is a change
 * the person made: it must say "unsaved" and let Save show what is missing.
 */
export function sendingFormChanged(initial: SendingForm, form: SendingForm): boolean {
  const keys: (keyof SendingForm)[] = ["sendMode", "smtpHost", "smtpPort", "smtpEncryption", "sameAccount", "smtpUser", "smtpPass", "fromName", "fromAddress", "replyFromAlias"];
  return keys.some((k) => initial[k] !== form[k]);
}

/** What saving does with the outbound connection: the fields to send and what blocks it. */
export interface OutboundPlan {
  patch: SendingPatch;
  blocker: SendingBlocker | null;
}

/**
 * The outbound connection when saving. While the mailbox sends nothing it is `unused`: it never
 * blocks saving, and it is saved only when complete (ready for when emails are turned on again).
 * Incomplete, nothing of it is sent: a new mailbox is created with `sendMode: "workspace"`, an
 * existing one keeps what it saved (never cleared). In use, it is saved and checked as usual.
 */
export function outboundPlan(saved: SavedSending | null | undefined, form: SendingForm, opts: { unused: boolean }): OutboundPlan {
  const blocker = sendingBlocker(saved, form);
  if (!opts.unused) return { patch: buildSendingPatch(saved, form), blocker };
  if (blocker === null) return { patch: buildSendingPatch(saved, form), blocker: null };
  return { patch: saved ? {} : { sendMode: "workspace" }, blocker: null };
}

/**
 * Whether the form holds a complete connection of the mailbox's own (it sends as itself, nothing
 * missing): what the review and Outbound mean by a connection saved but not used while nothing is sent.
 */
export function completeOwnOutbound(saved: SavedSending | null | undefined, form: SendingForm): boolean {
  return sendsAsItself(form.sendMode) && sendingBlocker(saved, form) === null;
}

/**
 * The line under Outbound's collapsed form while nothing is sent: a saved mailbox keeps what it
 * saved; a new one with a complete connection typed saves it without using it; else none.
 */
export function outboundOffNote(isEdit: boolean, completeOwn: boolean): "kept" | "savedUnused" | null {
  if (isEdit) return "kept";
  return completeOwn ? "savedUnused" : null;
}

/**
 * The ways of sending locked while the mailbox is the workspace sender, which sends through this
 * mailbox's own server: all but its own server, until another workspace sender is chosen (the
 * server refuses them too). A mailbox not on its own server is not offered as the sender at all.
 */
export function modesLockedBySender(isWorkspaceSender: boolean, mode: MailboxSendMode): MailboxSendMode[] {
  return isWorkspaceSender && mode === "own-smtp" ? MAILBOX_SEND_MODES.filter((m) => m !== "own-smtp") : [];
}

/** Whether a mailbox sends as an address that is not its own (typed or saved), in any case. */
export function sendsAsOtherAddress(fromAddress: string | null | undefined, address: string): boolean {
  const other = (fromAddress ?? "").trim().toLowerCase();
  return !!other && other !== address.trim().toLowerCase();
}
