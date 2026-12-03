import { sendModeOf } from "./mailbox-sending";

/**
 * Saving a copy of what a mailbox sends in its Sent folder (IMAP APPEND), so the replies show in
 * that mailbox in the team's email app. Only for emails sent as the
 * mailbox (its own server, or the workspace server with its address); the workspace sender itself
 * does not send as this mailbox, and a mailbox that sends nothing has nothing to copy.
 */

/** Hosts written exactly: providers that already keep in Sent what is sent through their SMTP server. */
const PROVIDER_HOSTS = [
  "smtp.gmail.com",
  "smtp.googlemail.com",
  "smtp.office365.com",
  "outlook.office365.com",
  "smtp-mail.outlook.com",
  "smtp.live.com",
  "smtp.mail.yahoo.com",
];

/** Hosts by pattern: any subdomain of gmail.com, and Zoho's servers in every region (com, eu, in, com.au…). */
const PROVIDER_PATTERNS = [
  /^([a-z0-9-]+\.)+gmail\.com$/,
  /^smtp\.zoho\.[a-z]{2,}(\.[a-z]{2,})?$/,
  /^smtppro\.zoho\.[a-z]{2,}(\.[a-z]{2,})?$/,
];

const hostOf = (host?: string | null) => (host ?? "").trim().toLowerCase().replace(/\.$/, "");

/** Whether the SMTP server is a provider that already saves a copy of what is sent through it (case does not matter). */
export function providerSavesSent(smtpHost?: string | null): boolean {
  const host = hostOf(smtpHost);
  if (!host) return false;
  return PROVIDER_HOSTS.includes(host) || PROVIDER_PATTERNS.some((p) => p.test(host));
}

/**
 * The setting a NEW mailbox starts with (the backend applies the same rule): through the workspace
 * server the copy can never reach the mailbox otherwise, so on; with its own server on, unless the
 * provider already saves it; never for the workspace sender, which does not send as this mailbox.
 */
export function defaultSaveSentCopy(sendMode: string | null | undefined, smtpHost: string | null | undefined): boolean {
  const mode = sendModeOf(sendMode);
  if (mode === "workspace-as-address") return true;
  if (mode === "own-smtp") return !providerSavesSent(smtpHost);
  return false;
}

/** Whether Outbound offers the setting: only while emails are sent, and sent as this mailbox. */
export function sentCopyOffered(sendMode: string | null | undefined, sendsNothing: boolean): boolean {
  if (sendsNothing) return false;
  const mode = sendModeOf(sendMode);
  return mode === "own-smtp" || mode === "workspace-as-address";
}

/** Whether Outbound explains that the provider already keeps the copy (its own server, a known provider). */
export function showsProviderNote(sendMode: string | null | undefined, smtpHost: string | null | undefined): boolean {
  return sendModeOf(sendMode) === "own-smtp" && !defaultSaveSentCopy(sendMode, smtpHost);
}

export type SentFolderProblem = "sameAsRead";

/** A folder as the server compares it here: case does not matter, and an empty one is INBOX. */
const folderKey = (folder?: string | null) => (folder?.trim() || "INBOX").toLowerCase();

/**
 * Why the chosen Sent folder cannot be saved: it is the folder the mailbox reads, so our own
 * replies would come back as tickets. Detecting automatically (null) is never a problem here.
 */
export function sentFolderProblem(sentFolder: string | null | undefined, imapFolder: string | null | undefined): SentFolderProblem | null {
  if (!sentFolder?.trim()) return null;
  return folderKey(sentFolder) === folderKey(imapFolder) ? "sameAsRead" : null;
}

/** The setting as the form holds it. */
export interface SentCopyForm {
  saveSentCopy: boolean;
  /** null: detect it automatically */
  sentFolder: string | null;
  /** The folder the mailbox reads, as in the form now */
  imapFolder: string;
}

/** The setting as the backend returns it; servers before it send nothing (off, detect). */
export interface SavedSentCopy {
  saveSentCopy?: boolean;
  sentFolder?: string | null;
}

export interface SentCopyPatch {
  saveSentCopy?: boolean;
  sentFolder?: string | null;
}

export interface SentCopyPlan {
  patch: SentCopyPatch;
  problem: SentFolderProblem | null;
}

/**
 * What saving sends of the setting, and what blocks it. Not offered, nothing is sent (an existing
 * mailbox keeps what it saved). A new mailbox states it; an existing one sends only what changed.
 * The folder only counts while copies are saved: off, it is neither sent nor checked.
 */
export function sentCopyPlan(saved: SavedSentCopy | null | undefined, form: SentCopyForm, opts: { offered: boolean }): SentCopyPlan {
  if (!opts.offered) return { patch: {}, problem: null };
  const problem = form.saveSentCopy ? sentFolderProblem(form.sentFolder, form.imapFolder) : null;
  if (!saved) {
    return { patch: form.saveSentCopy ? { saveSentCopy: true, sentFolder: form.sentFolder } : { saveSentCopy: false }, problem };
  }
  const patch: SentCopyPatch = {};
  if (form.saveSentCopy !== (saved.saveSentCopy ?? false)) patch.saveSentCopy = form.saveSentCopy;
  if (form.saveSentCopy && form.sentFolder !== (saved.sentFolder ?? null)) patch.sentFolder = form.sentFolder;
  return { patch, problem };
}

/**
 * The folders the select offers after "Detect automatically": those of the connection test; before
 * any test (editing) the saved one, so what is chosen is always listed.
 */
export function sentFolderOptions(testFolders: string[], chosen: string | null): string[] {
  if (chosen && !testFolders.includes(chosen)) return [chosen, ...testFolders];
  return testFolders;
}

/** What the review says about the copy: null when none is saved; else the folder chosen, or null folder for detected. */
export function sentCopySummary(offered: boolean, saveSentCopy: boolean, sentFolder: string | null): { folder: string | null } | null {
  return offered && saveSentCopy ? { folder: sentFolder } : null;
}
