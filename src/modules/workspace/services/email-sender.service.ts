import type { ConnectionErrorCode } from "@modules/workspace/components/ConnectionTestResult";
import type { ResolvedServers } from "@modules/shared/domain/mail-server-suggestion";
import { http } from "@modules/app/modules/http/domain/http";

/** The mailbox the workspace sender sends as, with that mailbox's server; never its passwords. */
export interface EmailSenderMailboxDto {
  id: string;
  address: string;
  fromName?: string | null;
  smtpHost?: string | null;
}

export interface EmailSenderDto {
  id: string;
  /** Its own server: while it sends as a mailbox, the one kept for going back to it (empty when there is none) */
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  hasPassword: boolean;
  /** Saved encrypted, but the key changed since: it has to be typed again */
  passwordUnreadable?: boolean;
  smtpFrom: string;
  encryption?: string;
  fromName?: string | null;
  fromEmail?: string | null;
  /** One of the workspace's mailboxes it sends as; null or missing: its own server */
  mailboxId?: string | null;
  /** That mailbox, while it can send for it; null when not linked (or the link cannot send) */
  mailbox?: EmailSenderMailboxDto | null;
}

/** The workspace sender as saved: one of the mailboxes (by id), or a server of its own. */
export type SaveEmailSenderRequest =
  | { mailboxId: string }
  | {
    mailboxId?: null;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
    smtpPass: string;
    smtpFrom: string;
    encryption?: string;
    fromName?: string | null;
    fromEmail?: string | null;
  };

/** A connection test: of a mailbox's own server (as saved), or of the server typed. */
export type TestEmailSenderRequest =
  | { mailboxId: string }
  | {
    mailboxId?: null;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
    smtpPass: string;
    encryption?: string;
  };

export async function getEmailSender(slug: string): Promise<EmailSenderDto | null> {
  const res = await http.get<EmailSenderDto | null>(`/workspaces/${slug}/email-sender`, {
    headers: { 'X-Silent-Errors': 'true' },
  });
  // No sender comes back as an empty body, not null: anything but a sender is "none"
  return res.data || null;
}

export async function saveEmailSender(slug: string, data: SaveEmailSenderRequest): Promise<{ id: string }> {
  const res = await http.post<{ id: string }>(`/workspaces/${slug}/email-sender`, data);
  return res.data;
}

export async function deleteEmailSender(slug: string): Promise<void> {
  await http.delete(`/workspaces/${slug}/email-sender`);
}

export async function testEmailSender(slug: string, data: TestEmailSenderRequest): Promise<{ success: boolean; error?: string; errorCode?: ConnectionErrorCode }> {
  const res = await http.post<{ success: boolean; error?: string; errorCode?: ConnectionErrorCode }>(`/workspaces/${slug}/email-sender/test`, data);
  return res.data;
}

export async function resolveMailServer(slug: string, domain: string): Promise<ResolvedServers> {
  const res = await http.post<ResolvedServers>(
    `/workspaces/${slug}/resolve-mail-server`,
    { domain },
  );
  return res.data;
}
