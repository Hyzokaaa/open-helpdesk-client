import axios from "axios";
import { http } from "@modules/app/modules/http/domain/http";
import { API_URL } from "@modules/app/domain/constants/env";
import { trackEvent } from "@modules/analytics/domain/analytics";
import { browserLanguage, setSiteLanguage, uiLanguageOf } from "@modules/app/i18n/translations";

const portalHttp = axios.create({ baseURL: API_URL });

export interface PortalInfo {
  name: string;
  slug: string;
  palette: string | null;
  /** Missing on older servers: open */
  portalEnabled?: boolean;
  publicKbEnabled?: boolean;
  /** The language the portal starts in, when an admin picked one; missing on older servers */
  defaultLanguage?: string | null;
  /** Its logo, shown above its name; missing on older servers */
  logo?: string | null;
  /** Its square icon: the tab's icon, and above its name when it has no logo; missing on older servers */
  icon?: string | null;
}

export interface PortalCustomField {
  id: string;
  name: string;
  type: "text" | "number" | "select" | "multi-select" | "date" | "checkbox";
  required: boolean;
  options: string[] | null;
}

export interface PortalDepartment {
  id: string;
  name: string;
}

export interface CreatePortalTicketData {
  name: string;
  email: string;
  subject: string;
  description: string;
  uploadTokens?: string[];
  customFields?: Record<string, unknown>;
  departmentId?: string;
}

export interface CreatePortalTicketResponse {
  ticketNumber: string;
  /** null when the email already has an account: the link is emailed to that inbox only */
  portalToken: string | null;
  message: string;
}

export interface PortalTicketComment {
  id: string;
  content: string;
  authorName: string;
  isReporter: boolean;
  /** Written by whoever opened this link: their replies sit on their side. */
  isOwn: boolean;
  /** Written by someone of the team, as opposed to the reporter or another customer. */
  isTeam: boolean;
  createdAt: string;
}

export interface PortalTicketAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  downloadUrl: string;
  /** The reply it came with, or null when it belongs to the ticket itself. */
  commentId: string | null;
  createdAt: string | null;
}

export interface PortalTicketDetail {
  ticketNumber: string;
  name: string;
  description: string;
  /** The behaviour of its status (open, pending…). */
  status: string;
  /** The workspace's name for its status; null, the behaviour in the reader's language. */
  statusName?: string | null;
  /** Its status's and category's names in other languages; the requester reads theirs. */
  statusTranslations?: Record<string, string>;
  categoryTranslations?: Record<string, string>;
  /** The colour of its status, a palette token (blue, green…). */
  statusColor?: string | null;
  priority: string;
  categoryName: string | null;
  customFields: Record<string, unknown>;
  /** The values with the name and type of their field, in the workspace's order */
  customFieldValues?: { name: string; type: string; value: unknown }[];
  createdAt: string;
  reporterName: string;
  workspaceName: string;
  workspaceSlug: string;
  workspacePalette: string | null;
  /** Its logo, shown above its name; missing on older servers */
  workspaceLogo?: string | null;
  /** Its square icon: the tab's icon, and above its name when it has no logo; missing on older servers */
  workspaceIcon?: string | null;
  attachments: PortalTicketAttachment[];
  comments: PortalTicketComment[];
  /** For the requester: until when they can say it is not solved (null: too late, or not resolved). Absent for others. */
  reopenUntil?: string | null;
}

export interface PortalStagedUpload {
  token: string;
  originalName: string;
  mimeType: string;
  size: number;
}

/** The ticket an own portal link opens, asked while signed in (the portal may be closed) */
export async function resolveOwnPortalLink(token: string): Promise<{ workspaceSlug: string; ticketId: string }> {
  const res = await http.get<{ workspaceSlug: string; ticketId: string }>(`/portal-links/${encodeURIComponent(token)}`, { headers: { "X-Silent-Errors": "true" } });
  return res.data;
}

/** The portal's workspace; its pages speak the language it picked from then on */
export async function getPortalInfo(slug: string): Promise<PortalInfo> {
  const res = await portalHttp.get<PortalInfo>(`/portal/${slug}`);
  setSiteLanguage(res.data.defaultLanguage);
  return res.data;
}

export async function getPortalCustomFields(slug: string): Promise<PortalCustomField[]> {
  const res = await portalHttp.get<PortalCustomField[]>(`/portal/${slug}/custom-fields`);
  return res.data;
}

export async function getPortalDepartments(slug: string): Promise<PortalDepartment[]> {
  const res = await portalHttp.get<PortalDepartment[]>(`/portal/${slug}/departments`);
  return res.data;
}

export async function createPortalTicket(
  slug: string,
  data: CreatePortalTicketData,
): Promise<CreatePortalTicketResponse> {
  // An account made for the sender speaks the language the portal was read in
  const res = await portalHttp.post<CreatePortalTicketResponse>(
    `/portal/${slug}/tickets`,
    { ...data, language: uiLanguageOf(browserLanguage()).code },
  );
  trackEvent("ticket-created", { channel: "portal" });
  return res.data;
}

export async function getPortalTicket(portalToken: string): Promise<PortalTicketDetail> {
  const res = await portalHttp.get<PortalTicketDetail>(`/portal/tickets/${portalToken}`);
  return res.data;
}

export async function addPortalComment(portalToken: string, content: string, uploadTokens: string[] = []): Promise<void> {
  await portalHttp.post(
    `/portal/tickets/${portalToken}/comments`,
    uploadTokens.length > 0 ? { content, uploadTokens } : { content },
  );
  trackEvent("comment-created", { visibility: "public" });
}

/** The requester says it is not solved: the message is posted as their reply and the ticket reopens. */
export async function reopenPortalTicket(portalToken: string, content: string): Promise<void> {
  await portalHttp.post(`/portal/tickets/${portalToken}/reopen`, { content });
}

// Knowledge Base (public)

export interface PortalKbCategory {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  articleCount: number;
}

export interface PortalKbArticlePreview {
  id: string;
  title: string;
  slug: string;
  content: string;
}

export interface PortalKbArticleDetail {
  id: string;
  title: string;
  slug: string;
  content: string;
  category: { name: string; slug: string } | null;
}

export async function getPortalKbCategories(slug: string): Promise<PortalKbCategory[]> {
  const res = await portalHttp.get<PortalKbCategory[]>(`/portal/${slug}/kb/categories`);
  return res.data;
}

export async function getPortalKbArticles(slug: string, categorySlug: string): Promise<PortalKbArticlePreview[]> {
  const res = await portalHttp.get<PortalKbArticlePreview[]>(`/portal/${slug}/kb/categories/${categorySlug}/articles`);
  return res.data;
}

export async function getPortalKbArticle(slug: string, articleSlug: string): Promise<PortalKbArticleDetail> {
  const res = await portalHttp.get<PortalKbArticleDetail>(`/portal/${slug}/kb/articles/${articleSlug}`);
  return res.data;
}

export async function searchPortalKb(slug: string, query: string): Promise<PortalKbArticlePreview[]> {
  const res = await portalHttp.get<PortalKbArticlePreview[]>(`/portal/${slug}/kb/search`, { params: { q: query } });
  return res.data;
}

export async function portalStageUpload(
  slug: string,
  file: File,
): Promise<PortalStagedUpload> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await portalHttp.post<PortalStagedUpload>(
    `/portal/${slug}/uploads`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return res.data;
}
