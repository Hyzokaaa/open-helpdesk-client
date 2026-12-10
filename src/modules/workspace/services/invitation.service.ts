import type { InvitationEmailFailure } from "../domain/invitation-email";
import { http } from "@modules/app/modules/http/domain/http";
import { trackEvent } from "@modules/analytics/domain/analytics";
import { setSiteLanguage } from "@modules/app/i18n/translations";

export interface InvitationItem {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  /** When the current link was issued: creation or the latest resend (missing on older servers) */
  lastSentAt?: string;
}

export interface InvitationDetail {
  id: string;
  workspaceName: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  accountExists: boolean;
  /** The language the invitation page starts in, when the workspace picked one; missing on older servers */
  defaultLanguage?: string | null;
}

export interface BatchInvitationResult {
  email: string;
  status: 'sent' | 'error';
  error?: string;
  /** Why it failed, to say in the user's language: already-member, already-invited. */
  code?: string;
  emailSent?: boolean;
  emailFailure?: InvitationEmailFailure;
}

export async function createInvitation(
  slug: string,
  data: { email: string; role: string },
): Promise<InvitationItem> {
  const res = await http.post<InvitationItem>(
    `/workspaces/${slug}/invitations`,
    data,
  );
  trackEvent("member-invited", { role: data.role });
  return res.data;
}

export async function createInvitationBatch(
  slug: string,
  invitations: { email: string; role: string }[],
): Promise<BatchInvitationResult[]> {
  const res = await http.post<BatchInvitationResult[]>(
    `/workspaces/${slug}/invitations/batch`,
    { invitations },
  );
  // One event per invitation actually sent, with the role it was sent for.
  res.data.forEach((result, i) => {
    const role = invitations[i]?.role;
    if (result.status === "sent" && role) trackEvent("member-invited", { role });
  });
  return res.data;
}

export async function listInvitations(slug: string): Promise<InvitationItem[]> {
  const res = await http.get<InvitationItem[]>(
    `/workspaces/${slug}/invitations`,
  );
  return res.data;
}

export async function getInvitationLink(
  slug: string,
  id: string,
): Promise<string> {
  const res = await http.get<{ link: string }>(
    `/workspaces/${slug}/invitations/${id}/link`,
  );
  return res.data.link;
}

export async function resendInvitation(
  slug: string,
  id: string,
): Promise<{ emailSent: boolean; emailFailure?: InvitationEmailFailure }> {
  const res = await http.post<{ emailSent: boolean; emailFailure?: InvitationEmailFailure }>(`/workspaces/${slug}/invitations/${id}/resend`);
  return res.data;
}

export async function cancelInvitation(
  slug: string,
  id: string,
): Promise<void> {
  await http.delete(`/workspaces/${slug}/invitations/${id}`);
}

export async function getInvitationByToken(
  token: string,
): Promise<InvitationDetail | null> {
  const res = await http.get<InvitationDetail>(
    `/invitations/by-token/${token}`,
  );
  // The page, and the account made from it, speak the workspace's language
  if (res.data) setSiteLanguage(res.data.defaultLanguage);
  return res.data;
}

export async function acceptInvitation(token: string): Promise<{ workspaceId: string; role: string }> {
  const res = await http.post<{ workspaceId: string; role: string }>(
    `/invitations/accept`,
    { token },
  );
  trackEvent("invitation-accepted");
  return res.data;
}

export async function rejectInvitation(token: string): Promise<void> {
  await http.post(`/invitations/reject`, { token });
}
