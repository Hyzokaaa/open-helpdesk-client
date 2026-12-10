import { http } from "@modules/app/modules/http/domain/http";
import { PaginatedResult } from "@modules/shared/domain/pagination-result";
import type { PersonCard, PersonSummary } from "@modules/shared/domain/person-summary";
import { trackEvent } from "@modules/analytics/domain/analytics";

export interface CommentItem {
  id: string;
  content: string;
  /** Null for an automatic message, which automatedBy names. */
  authorId: string | null;
  /** The email rule that added an automatic message; missing on older servers. */
  automatedBy?: { ruleId: string; ruleName: string } | null;
  mentionedUserIds: string[];
  createdAt: string | null;
  editedAt: string | null;
  author?: PersonSummary | null;
  /** Lines of quoted text folded under an emailed reply (its quote and signature). */
  quotedLines?: number;
}

export interface CommentEditItem {
  id: string;
  content: string;
  editedById: string;
  createdAt: string;
}

/** A page of comments with their authors and the people they mention, for their cards. */
export interface CommentPage extends PaginatedResult<CommentItem> {
  people?: Record<string, PersonCard>;
}

export async function listComments(
  workspaceId: string,
  ticketId: string,
  page = 1,
  limit = 50,
): Promise<CommentPage> {
  const res = await http.get<CommentPage>(
    `/workspaces/${workspaceId}/tickets/${ticketId}/comments?page=${page}&limit=${limit}`,
  );
  return res.data;
}

export async function editComment(
  workspaceId: string,
  ticketId: string,
  commentId: string,
  content: string,
): Promise<CommentItem> {
  const res = await http.patch<CommentItem>(
    `/workspaces/${workspaceId}/tickets/${ticketId}/comments/${commentId}`,
    { content },
  );
  return res.data;
}

/** The quoted message and signature an emailed reply carried. */
export async function getCommentQuotedText(workspaceId: string, ticketId: string, commentId: string): Promise<string> {
  const res = await http.get<{ content: string }>(
    `/workspaces/${workspaceId}/tickets/${ticketId}/comments/${commentId}/quoted-text`,
  );
  return res.data.content;
}

export async function getCommentHistory(
  workspaceId: string,
  ticketId: string,
  commentId: string,
): Promise<CommentEditItem[]> {
  const res = await http.get<CommentEditItem[]>(
    `/workspaces/${workspaceId}/tickets/${ticketId}/comments/${commentId}/history`,
  );
  return res.data;
}

/** A comment just sent; when it was sent as a status, how that went. */
export interface CreatedComment extends CommentItem {
  status?: { status: string; statusId: string };
  /** The comment went in, but the status did not change: somebody moved the ticket meanwhile. */
  statusError?: string;
}

export async function createComment(
  workspaceId: string,
  ticketId: string,
  content: string,
  /** Files uploaded beforehand with stageUpload, attached to the new comment. */
  uploadTokens: string[] = [],
  /** Sends it as this workspace status: refused, nothing is saved. */
  statusId?: string,
): Promise<CreatedComment> {
  const res = await http.post<CreatedComment>(
    `/workspaces/${workspaceId}/tickets/${ticketId}/comments`,
    { content, ...(uploadTokens.length > 0 && { uploadTokens }), ...(statusId && { statusId }) },
  );
  // The client has no internal notes: every comment is visible to the reporter.
  trackEvent("comment-created", { visibility: "public" });
  return res.data;
}
