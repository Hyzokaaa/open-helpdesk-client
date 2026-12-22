import type { ConnectionErrorCode } from "@modules/workspace/components/ConnectionTestResult";
import { http } from "@modules/app/modules/http/domain/http";
import type { MailboxSendMode, SendingPatch, TestSenderBody } from "@modules/workspace/domain/mailbox-sending";
import type { CustomerNotices, CustomerNoticesMuted } from "@modules/shared/domain/customer-notices";
import type { ResumeRequest } from "@modules/workspace/domain/mailbox-read-from";
import type { SentCopyPatch } from "@modules/workspace/domain/mailbox-sent-copy";

export interface MailboxDto {
  id: string;
  address: string;
  type: "imap";
  isActive: boolean;
  imapHost?: string | null;
  imapPort?: number | null;
  imapUser?: string | null;
  hasPassword?: boolean;
  /** Saved encrypted, but the key changed since: it has to be typed again */
  passwordUnreadable?: boolean;
  imapTls?: boolean | null;
  encryption?: string;
  imapFolder?: string | null;
  pollInterval?: number | null;
  lastSyncAt?: string | null;
  lastSyncDuration?: number | null;
  lastError?: string | null;
  addressMode?: string;
  acceptedAddresses?: string[];
  /** Which emails the customers of its new tickets receive; older servers send nothing (all of them) */
  customerNotices?: CustomerNotices;
  /** It never reads emails older than this instant; null: everything in its folder */
  readFrom?: string | null;
  /** When it was paused; null while it reads (or paused before the server kept it) */
  pausedAt?: string | null;
  postProcessAction?: string;
  postProcessFolder?: string | null;
  /** Was catch-all, which no longer exists: moved to "only this address" until saved with a mode again */
  catchAllRemoved?: boolean;
  /** With aliases, replies go out from the alias the customer wrote to */
  replyFromAlias?: boolean;
  /** How replies to this mailbox's tickets are sent; older backends send nothing (the workspace's sender) */
  sendMode?: MailboxSendMode;
  smtpHost?: string | null;
  smtpPort?: number | null;
  /** Empty means the IMAP user */
  smtpUser?: string | null;
  hasSmtpPassword?: boolean;
  /** Saved encrypted, but the key changed since: it has to be typed again */
  smtpPasswordUnreadable?: boolean;
  smtpEncryption?: string | null;
  fromName?: string | null;
  /** The address it sends as when not its own; null: its own */
  fromAddress?: string | null;
  /** The last email that could not go out through this mailbox's sender, until one goes out */
  lastSendError?: string | null;
  lastSendErrorAt?: string | null;
  /** Saves a copy of what it sends in its Sent folder; older servers send nothing (off) */
  saveSentCopy?: boolean;
  /** The Sent folder chosen; null detects it automatically */
  sentFolder?: string | null;
  /** The last copy that could not be saved in Sent, until one is (ISO date) */
  lastSentCopyError?: string | null;
  lastSentCopyErrorAt?: string | null;
  /** Its tickets still open, for "Also apply to its open tickets" when its customer emails change; older servers send nothing */
  openTicketCount?: number;
}

/** A new mailbox with everything, its outbound too, so it never reads with a half-saved setup. */
export interface CreateMailboxRequest extends SendingPatch, SentCopyPatch {
  address: string;
  imapHost: string;
  imapPort: number;
  imapUser: string;
  imapPass: string;
  imapTls?: boolean;
  encryption?: string;
  imapFolder?: string;
  pollInterval?: number;
  addressMode?: string;
  acceptedAddresses?: string[];
  customerNotices?: { muted: CustomerNoticesMuted };
  /** ISO instant, or null for everything in the folder */
  readFrom?: string | null;
  /** Created paused instead of reading at once */
  startPaused?: boolean;
  postProcessAction?: string;
  postProcessFolder?: string | null;
}

export interface UpdateMailboxRequest extends SendingPatch, SentCopyPatch {
  address?: string;
  isActive?: boolean;
  imapHost?: string | null;
  imapPort?: number | null;
  imapUser?: string | null;
  imapPass?: string | null;
  imapTls?: boolean | null;
  encryption?: string;
  imapFolder?: string | null;
  pollInterval?: number | null;
  addressMode?: string;
  acceptedAddresses?: string[];
  customerNotices?: { muted: CustomerNoticesMuted };
  /** With a change of customerNotices: its open tickets get them too (closed ones keep what they had) */
  applyToOpenTickets?: boolean;
  readFrom?: string | null;
  postProcessAction?: string;
  postProcessFolder?: string | null;
}

/** The saved mailbox; `ticketsChanged` says how many open tickets took its new customer emails, when asked to. */
export type UpdateMailboxResponse = MailboxDto & { ticketsChanged?: number };

export async function listMailboxes(slug: string): Promise<MailboxDto[]> {
  const res = await http.get<MailboxDto[]>(`/workspaces/${slug}/mailboxes`);
  return res.data;
}

export async function createMailbox(slug: string, data: CreateMailboxRequest): Promise<MailboxDto> {
  const res = await http.post(`/workspaces/${slug}/mailboxes`, data);
  return res.data;
}

export async function updateMailbox(slug: string, id: string, data: UpdateMailboxRequest): Promise<UpdateMailboxResponse> {
  const res = await http.patch(`/workspaces/${slug}/mailboxes/${id}`, data);
  return res.data;
}

export async function deleteMailbox(slug: string, id: string): Promise<void> {
  await http.delete(`/workspaces/${slug}/mailboxes/${id}`);
}

export interface TestConnectionResult {
  success: boolean;
  folders: string[];
  /** The folder the server marks as Sent (special use), or null; older servers send nothing */
  sentFolder?: string | null;
  error?: string;
  errorCode?: ConnectionErrorCode;
}

export async function testMailboxConnection(
  slug: string,
  data: { imapHost: string; imapPort: number; imapUser: string; imapPass: string; imapTls?: boolean; encryption?: string; mailboxId?: string },
): Promise<TestConnectionResult> {
  const res = await http.post(`/workspaces/${slug}/mailboxes/test-connection`, data);
  return res.data;
}

/** Signs in to the server that would send this mailbox's replies, without sending anything. */
export async function testMailboxSender(slug: string, data: TestSenderBody): Promise<{ success: boolean; error?: string; errorCode?: ConnectionErrorCode }> {
  const res = await http.post(`/workspaces/${slug}/mailboxes/test-sender`, data);
  return res.data;
}

export async function importMailboxEmails(
  slug: string,
  id: string,
  since?: string | null,
): Promise<{ processed: number; rejected: number; total: number }> {
  const res = await http.post<{ processed: number; rejected: number; total: number }>(
    `/workspaces/${slug}/mailboxes/${id}/import`,
    { since: since || undefined },
  );
  return res.data;
}

export async function pollMailboxNow(
  slug: string,
  id: string,
): Promise<{ processed: number; rejected: number; total: number }> {
  const res = await http.post<{ processed: number; rejected: number; total: number }>(
    `/workspaces/${slug}/mailboxes/${id}/poll-now`,
  );
  return res.data;
}

export async function pauseMailbox(slug: string, id: string): Promise<void> {
  await http.post(`/workspaces/${slug}/mailboxes/${id}/pause`);
}

/**
 * Resumes reading. `readFrom` (an ISO instant, or null for everything) moves the moment it reads from;
 * `sincePaused` has the server move it to the last good read before the pause; with neither it stays.
 */
export async function resumeMailbox(slug: string, id: string, body: ResumeRequest = {}): Promise<void> {
  await http.post(`/workspaces/${slug}/mailboxes/${id}/resume`, body);
}
