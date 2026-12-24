import type { UserLookupItem } from "@modules/user/services/user-lookup.service";
import { http } from "@modules/app/modules/http/domain/http";
import { completeExistingParam, filenameFromDisposition, ImportPreview, ImportSetting, overwriteParam } from "../domain/workspace-import";
import type { PreferenceValues } from "@modules/user/domain/preference-options";
import type { CustomerNoticeKind } from "@modules/shared/domain/customer-notices";
import type { SignupMethod, SignupSourceInfo } from "@modules/admin/domain/signup-origin";
import { trackEvent } from "@modules/analytics/domain/analytics";
import { isMissingWorkspace } from "../domain/workspace-slug-cache";

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Null when a system admin sees a workspace they are not a member of */
  role: string | null;
  ownerName?: string;
  palette: string | null;
  customDomain: string | null;
  customDomainVerified: boolean;
  /** Only in the system administrators' list (missing on older servers) */
  logo?: string | null;
  icon?: string | null;
  memberCount?: number;
  ticketCount?: number;
  createdAt?: string | null;
  /** Turned off by the installation's administrators; missing on older servers (no) */
  suspended?: boolean;
  suspendedReason?: string | null;
  /** Suspended because its owner was (administrators' list only) */
  suspendedWithOwner?: boolean;
}

export interface WorkspaceDetail {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Suspended by the installation's administrators (only they open it then); missing on older servers */
  suspended?: boolean;
  suspendedReason?: string | null;
  palette: string | null;
  /** The colours it has saved, also while it is shown in the default ones; missing on older servers */
  savedPalette?: string | null;
  /** What it does not have (WorkspaceFeature); missing on older servers (it has everything) */
  unavailableFeatures?: string[];
  /** Its domain only leads to the installation's address, until then (ISO) */
  customDomainRedirectsUntil?: string | null;
  /** Language of emails to people without an account yet; null falls back to the inviter's */
  defaultLanguage?: string | null;
  /** Whether an admin picked defaultLanguage; missing on older servers (no) */
  defaultLanguageChosen?: boolean;
  /** Anyone can open and follow tickets without signing in; missing on older servers (open) */
  portalEnabled?: boolean;
  /** Published articles can be read without signing in; missing on older servers (public) */
  publicKbEnabled?: boolean;
  customDomain: string | null;
  customDomainVerified: boolean;
  domainVerificationToken: string | null;
  /** Since when the daily check finds the domain not pointing here (ISO); missing on older servers */
  customDomainFailingSince?: string | null;
  /** Whether the session of other addresses is still carried over to the domain */
  customDomainTrusted?: boolean;
  /** Host custom domains point their CNAME to; null when the installation has none set */
  cnameTarget: string | null;
  appName: string | null;
  appSubtitle: string | null;
  /** The workspace's own avatar style; null keeps the installation's. Missing on older servers */
  avatarStyle?: string | null;
  /** Where the workspace's tickets open; null keeps the installation's. Missing on older servers */
  ticketOpenMode?: string | null;
  /** Days a resolved ticket stays reopenable by its customer writing to it; 0: never. Missing on older servers */
  reopenWindowDays?: number;
  logo: string | null;
  icon: string | null;
  /** Whether the current user owns it, and so may delete it. */
  isOwner?: boolean;
  /** Members in each role, for whoever may see the members; null for the rest, missing on older servers. */
  memberCounts?: Record<WorkspaceRoleName, number> | null;
  /** Whether it sends email from its own sender: whoever invites needs it, its settings are for its admins */
  hasEmailSender?: boolean;
}

export type WorkspaceRoleName = "admin" | "supervisor" | "agent" | "user";

export interface DomainVerificationResult {
  verified: boolean;
  dnsValid: boolean;
  txtValid: boolean;
  cnameTarget: string;
  txtRecord: string;
}

/** "Check now" on a verified domain that is failing: the daily check's rule, run on request. */
export interface CustomDomainRecheckResult {
  domain: string;
  /** Whether sessions are handed over to the domain after the check. */
  trusted: boolean;
  /** It was failing and passes now. */
  recovered: boolean;
  dnsValid: boolean;
  txtValid: boolean;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  autoCreated: boolean;
  organizationId: string | null;
  avatarUrl: string | null;
  /** No email is sent to this contact from the workspace (it still gets tickets and the portal). */
  emailsDisabled?: boolean;
  /** Who stopped the emails: a rule or an admin; null when they are sent. */
  emailsDisabledReason?: EmailsDisabledReason | null;
  /** Suspended in this workspace. */
  suspended?: boolean;
}

export type EmailsDisabledReason =
  | { by: "rule"; ruleId: string; ruleName: string }
  | { by: "admin"; userId: string; userName: string };


/** The workspaces the person is a member of (for system administrators too; every workspace is listWorkspaceDirectory). */
export async function listWorkspaces(): Promise<Workspace[]> {
  const res = await http.get<Workspace[]>("/workspaces");
  return res.data;
}

export async function getWorkspace(slug: string, options?: { silent?: boolean }): Promise<WorkspaceDetail> {
  const res = await http.get<WorkspaceDetail>(
    `/workspaces/${slug}`,
    options?.silent ? { headers: { "X-Silent-Errors": "true" } } : undefined,
  );
  return res.data;
}

/**
 * The current address of a workspace reached by an old one; null when the server says there is
 * none for the caller (unknown, or not theirs). Any other failure (no connection, say) is thrown:
 * it tells nothing about the workspace.
 */
export async function resolveWorkspaceSlug(slug: string): Promise<string | null> {
  try {
    const res = await http.get<{ slug: string }>(`/workspaces/resolve-slug?slug=${encodeURIComponent(slug)}`, { headers: { "X-Silent-Errors": "true" } });
    return res.data.slug;
  } catch (error) {
    if (isMissingWorkspace(error)) return null;
    throw error;
  }
}

export async function checkSlug(name: string): Promise<{ slug: string; available: boolean; suggestions: string[] }> {
  const res = await http.get<{ slug: string; available: boolean; suggestions: string[] }>(`/workspaces/check-slug?name=${encodeURIComponent(name)}`);
  return res.data;
}

export async function createWorkspace(data: {
  name: string;
  description: string;
  /** Picked while creating it: leads its portal, sign-in page on its domain and new members */
  defaultLanguage?: string;
  /** What the person agreed to beforehand, when an extension asks (useWorkspaceOpening) */
  confirmation?: unknown;
}): Promise<{ id: string; name: string; slug: string }> {
  const res = await http.post("/workspaces", data);
  trackEvent("workspace-created");
  return res.data;
}

/** A member of the staff as pickers show them. */
export interface StaffLookupItem {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  /** A contact's organization; missing on older servers. */
  organizationName?: string | null;
}

/** A row of the Members or Contacts page. */
export interface WorkspacePersonItem extends WorkspaceMember {
  organizationName: string | null;
  /** When they joined the workspace (ISO). */
  joinedAt: string | null;
}

export interface WorkspacePeoplePage {
  items: WorkspacePersonItem[];
  total: number;
  page: number;
  limit: number;
}

export type StaffStatus = "all" | "active" | "suspended";
export type ContactOrigin = "all" | "email" | "invited";

export interface PeoplePageParams {
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  page: number;
  limit: number;
}

/** The Members page: the staff, searched, filtered, sorted and paged on the server. */
export async function listStaffPage(slug: string, params: PeoplePageParams & { role?: string; status?: StaffStatus }): Promise<WorkspacePeoplePage> {
  const res = await http.get<WorkspacePeoplePage>(`/workspaces/${slug}/members`, {
    params: { ...params, role: params.role || undefined, status: params.status === "all" ? undefined : params.status },
  });
  return res.data;
}

/** The Contacts page: the User role, searched, filtered, sorted and paged on the server. */
export async function listContactsPage(
  slug: string,
  params: PeoplePageParams & { organizationId?: string; origin?: ContactOrigin; emailsStopped?: boolean },
): Promise<WorkspacePeoplePage> {
  const { emailsStopped, ...rest } = params;
  const res = await http.get<WorkspacePeoplePage>(`/workspaces/${slug}/contacts`, {
    params: { ...rest, organizationId: rest.organizationId || undefined, origin: rest.origin === "all" ? undefined : rest.origin, emails: emailsStopped ? "stopped" : undefined },
  });
  return res.data;
}

/** People of the installation who are not in the workspace yet, matching what was typed: for Add member. */
export async function lookupMemberCandidates(slug: string, q: string, limit = 10): Promise<UserLookupItem[]> {
  const res = await http.get<UserLookupItem[]>(`/workspaces/${slug}/members/candidates`, { params: { q, limit } });
  return res.data;
}

/** The most people a lookup returns (the server caps it there too). */
export const STAFF_LOOKUP_LIMIT = 20;

/** Anyone in the workspace matching what was typed, contacts first and the staff with their role. */
export async function lookupPeople(slug: string, q: string, limit = STAFF_LOOKUP_LIMIT): Promise<StaffLookupItem[]> {
  const res = await http.get<StaffLookupItem[]>(`/workspaces/${slug}/contacts/lookup`, { params: { q: q || undefined, limit } });
  return res.data;
}

/** Who in the workspace has exactly this email, with their role; null for nobody. */
export async function findPersonByEmail(slug: string, email: string): Promise<StaffLookupItem | null> {
  const res = await http.get<StaffLookupItem[]>(`/workspaces/${slug}/contacts/lookup`, { params: { email } });
  return res.data[0] ?? null;
}

/** Staff matching what was typed (the first ones by name with nothing typed), for pickers. */
/** The team matching what was typed; with an organization, also its contacts after the team. */
export async function lookupStaff(slug: string, q: string, limit = STAFF_LOOKUP_LIMIT, organizationId?: string | null): Promise<StaffLookupItem[]> {
  const res = await http.get<StaffLookupItem[]>(`/workspaces/${slug}/members/lookup`, { params: { q: q || undefined, limit, organizationId: organizationId || undefined } });
  return res.data;
}

export async function addMember(
  slug: string,
  data: { userId: string; role: string },
): Promise<WorkspaceMember> {
  const res = await http.post<WorkspaceMember>(
    `/workspaces/${slug}/members`,
    data,
  );
  return res.data;
}

export async function updateWorkspace(
  slug: string,
  data: { name?: string; description?: string; slug?: string },
): Promise<{ id: string; name: string; slug: string; description: string }> {
  const res = await http.patch(`/workspaces/${slug}`, data);
  return res.data;
}

/** Deletes it recoverably: it can be restored until `purgeAt`, then it is erased for good. */
export async function deleteWorkspace(slug: string, confirmName: string): Promise<{ id: string; purgeAt: string }> {
  const res = await http.delete(`/workspaces/${slug}`, { data: { confirmName } });
  return res.data;
}

export interface DeletedWorkspace {
  id: string;
  name: string;
  slug: string;
  deletedAt: string | null;
  purgeAt: string | null;
  deletedBy: string | null;
}

/** The caller's own deleted workspaces; `all` lists every one, for system admins. */
export async function listDeletedWorkspaces(scope?: "all"): Promise<DeletedWorkspace[]> {
  const res = await http.get<DeletedWorkspace[]>("/workspaces/deleted", { params: scope ? { scope } : undefined });
  return res.data;
}

/** `confirmation`: what the person agreed to beforehand, when an extension asks (useWorkspaceOpening). */
export async function restoreDeletedWorkspace(id: string, confirmation?: unknown): Promise<{ id: string; name: string; slug: string }> {
  const res = await http.post(`/workspaces/deleted/${id}/restore`, confirmation ? { confirmation } : undefined);
  return res.data;
}

/** Erases a deleted workspace now instead of on its purge date (system admins). */
export async function purgeDeletedWorkspace(id: string): Promise<void> {
  await http.delete(`/workspaces/deleted/${id}`);
}

export async function changeMemberRole(
  slug: string,
  userId: string,
  role: string,
): Promise<void> {
  await http.patch(`/workspaces/${slug}/members/${userId}/role`, { role });
}

export async function updateContactName(
  slug: string,
  userId: string,
  firstName: string,
  lastName: string,
): Promise<void> {
  await http.patch(`/workspaces/${slug}/members/${userId}/name`, { firstName, lastName });
}

export async function updateMemberOrganization(
  slug: string,
  userId: string,
  organizationId: string | null,
): Promise<void> {
  await http.patch(`/workspaces/${slug}/members/${userId}/organization`, { organizationId });
}

/** Stops or resumes the emails to a contact of the workspace. */
export async function setContactEmailsDisabled(
  slug: string,
  userId: string,
  disabled: boolean,
): Promise<{ emailsDisabled: boolean; emailsDisabledReason: EmailsDisabledReason | null }> {
  const res = await http.patch(`/workspaces/${slug}/members/${userId}/emails`, { disabled });
  return res.data;
}

export async function removeMember(
  slug: string,
  userId: string,
): Promise<void> {
  await http.delete(`/workspaces/${slug}/members/${userId}`);
}

export async function updateWorkspaceDefaultLanguage(slug: string, language: string): Promise<void> {
  await http.patch(`/workspaces/${slug}/default-language`, { language });
}

/** Gives every member the workspace's default language; says how many had another one */
export async function applyWorkspaceDefaultLanguage(slug: string): Promise<{ language: string; members: number; changed: number; kept: number }> {
  const res = await http.post<{ language: string; members: number; changed: number; kept: number }>(`/workspaces/${slug}/default-language/apply`);
  return res.data;
}

export async function updateWorkspacePalette(
  slug: string,
  palette: string | null,
): Promise<void> {
  await http.patch(`/workspaces/${slug}/palette`, { palette });
}

export interface SlaPriorityTargets {
  critical: number | null;
  high: number | null;
  medium: number | null;
  low: number | null;
}

export interface SlaPolicy {
  firstResponse: SlaPriorityTargets;
  resolution: SlaPriorityTargets;
}

export async function getSlaPolicy(slug: string, options?: { silent?: boolean }): Promise<{ slaPolicy: SlaPolicy | null }> {
  const res = await http.get<{ slaPolicy: SlaPolicy | null }>(
    `/workspaces/${slug}/sla`,
    options?.silent ? { headers: { 'X-Silent-Errors': 'true' } } : undefined,
  );
  return res.data;
}

export async function updateSlaPolicy(
  slug: string,
  slaPolicy: SlaPolicy | null,
): Promise<void> {
  await http.patch(`/workspaces/${slug}/sla`, { slaPolicy });
}

// Import members

export interface ImportPreviewRow {
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  status: "new_user" | "existing_user";
}

export interface ImportPreviewError {
  row: number;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  error: string;
}

export interface ImportPreviewResult {
  valid: ImportPreviewRow[];
  errors: ImportPreviewError[];
  summary: { toCreate: number; errors: number; alreadyMembers: number };
}

export interface ImportConfirmResult {
  created: number;
  added: number;
  skipped: number;
}

export async function importMembersPreview(
  slug: string,
  file: File,
): Promise<ImportPreviewResult> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await http.post<ImportPreviewResult>(
    `/workspaces/${slug}/members/import/preview`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return res.data;
}

export async function importMembersConfirm(
  slug: string,
  rows: Array<{ email: string; firstName: string; lastName: string; role: string }>,
  skipVerification = false,
): Promise<ImportConfirmResult> {
  const res = await http.post<ImportConfirmResult>(
    `/workspaces/${slug}/members/import/confirm`,
    { rows, skipVerification },
  );
  return res.data;
}

export function getImportTemplateUrl(slug: string): string {
  return `/workspaces/${slug}/members/import/template`;
}

export async function downloadImportTemplate(slug: string): Promise<void> {
  const res = await http.get(`/workspaces/${slug}/members/import/template`, {
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const a = document.createElement("a");
  a.href = url;
  a.download = "import-members-template.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export interface PortalAccess {
  portalEnabled: boolean;
  publicKbEnabled: boolean;
}

/** Opens or closes the portal and, separately, the public knowledge base; only what is given changes */
export async function updatePortalAccess(slug: string, change: Partial<PortalAccess>): Promise<PortalAccess> {
  const res = await http.patch<PortalAccess>(`/workspaces/${slug}/portal-access`, change);
  return res.data;
}

/** Bytes moved so far, and the total when the other side announced it. */
export type TransferProgress = (loaded: number, total: number | undefined) => void;

/**
 * The workspace as a file encrypted with `password`, and the name the server gave it. Large
 * workspaces carry their files too, so this may take minutes; `onProgress` follows the download.
 * With `includeCredentials` the file also carries mailbox and sender passwords and webhook
 * secrets; API keys are never exported.
 */
export async function exportWorkspace(
  slug: string,
  password: string,
  onProgress?: TransferProgress,
  includeCredentials = false,
  /** A deleted workspace, exported by a system admin before it is purged. */
  deletedId?: string,
): Promise<{ blob: Blob; filename: string }> {
  const res = await http.post<Blob>(deletedId ? `/workspaces/deleted/${deletedId}/export` : `/workspaces/${slug}/export`, { password, includeCredentials }, {
    responseType: "blob",
    onDownloadProgress: onProgress ? (e) => onProgress(e.loaded, e.total) : undefined,
  });
  const disposition = res.headers["content-disposition"] as string | undefined;
  trackEvent("workspace-exported");
  return { blob: res.data, filename: filenameFromDisposition(disposition, `${slug}.ohd`) };
}

/** An export is read from an uploaded file or fetched by the server from an export link. */
export type ImportSource = { kind: "file"; file: File } | { kind: "url"; url: string };

function importForm(source: ImportSource, password: string): FormData {
  const form = new FormData();
  if (source.kind === "file") form.append("file", source.file, source.file.name);
  else form.append("url", source.url);
  if (password) form.append("password", password);
  return form;
}

/**
 * What an export brings, read by the server without importing anything. The file is uploaded
 * here and again by importWorkspace; `onProgress` follows each upload.
 */
export async function previewWorkspaceImport(
  slug: string,
  source: ImportSource,
  password: string,
  onProgress?: TransferProgress,
): Promise<ImportPreview> {
  // No Content-Type: the browser sets multipart/form-data with its boundary
  const res = await http.post<ImportPreview>(`/workspaces/${slug}/import/preview`, importForm(source, password), {
    onUploadProgress: onProgress ? (e) => onProgress(e.loaded, e.total) : undefined,
  });
  return res.data;
}

export interface ImportResult {
  usersCreated: number;
  membersAdded: number;
  tagsImported: number;
  /** The workspace's own ticket statuses created (built-in ones map onto the target's); absent before 1.41. */
  ticketStatusesImported?: number;
  /** Statuses that did not fit the limit: their tickets took the default status of their behaviour. */
  ticketStatusesSkipped?: number;
  categoriesImported: number;
  organizationsImported: number;
  departmentsImported: number;
  projectsImported: number;
  ticketsImported: number;
  /** Tickets the workspace already had, left as they were (not completed, or lacking nothing); reported as a notice */
  ticketsAlreadyPresent?: number;
  /** Tickets the workspace already had that the import completed (completeExisting); reported as a notice */
  ticketsCompleted?: number;
  commentsImported: number;
  /** Comments the import could not place; reported as a warning */
  commentsSkipped: number;
  descriptionEditsImported: number;
  commentEditsImported: number;
  attachmentsImported: number;
  /** Attachments whose file the export did not carry (older exports); reported as a warning */
  attachmentsSkipped: number;
  /** Attachments of tickets the workspace already had and did not complete, so not imported again */
  attachmentsOfExistingTickets?: number;
  participantsImported: number;
  cannedResponsesImported: number;
  customFieldsImported: number;
  csatResponsesImported: number;
  kbCategoriesImported: number;
  kbArticlesImported: number;
  auditLogImported: number;
  /** Mailboxes arrive paused, so they do not read the same inbox as the source */
  mailboxesImported: number;
  emailRulesImported: number;
  /** Webhooks arrive disabled */
  webhooksImported: number;
  /** Target settings the import overwrote, among those asked for; a custom domain arrives unverified */
  settingsApplied: ImportSetting[];
  /** Why the custom domain asked for was not set, or null */
  customDomainSkipped: string | null;
  /** Whether the export carried passwords and secrets; without them they must be entered again */
  credentialsIncluded: boolean;
}

/**
 * Without `overwrite` the import changes none of the target's settings. With `completeExisting`
 * the tickets the workspace already has get what they lack (empty fields, missing comments,
 * attachments...) instead of being left alone; nothing already there is changed or removed.
 */
export async function importWorkspace(
  slug: string,
  source: ImportSource,
  password: string,
  overwrite: ImportSetting[] = [],
  onProgress?: TransferProgress,
  completeExisting = false,
): Promise<ImportResult> {
  const res = await http.post<ImportResult>(`/workspaces/${slug}/import`, importForm(source, password), {
    params: { overwrite: overwriteParam(overwrite), completeExisting: completeExistingParam(completeExisting) },
    onUploadProgress: onProgress ? (e) => onProgress(e.loaded, e.total) : undefined,
  });
  trackEvent("workspace-imported");
  return res.data;
}

/** A single-use link to an export encrypted with `password`; the importer needs both. */
export async function createExportToken(
  slug: string,
  password: string,
  includeCredentials = false,
): Promise<{ url: string; expiresAt: string }> {
  const res = await http.post<{ url: string; expiresAt: string }>(
    `/workspaces/${slug}/export/token`, { password, includeCredentials },
  );
  trackEvent("workspace-exported");
  return res.data;
}

export async function setCustomDomain(slug: string, domain: string | null, autoVerify?: boolean): Promise<{ customDomain: string | null; customDomainVerified: boolean; domainVerificationToken: string | null; cnameTarget: string | null }> {
  const res = await http.patch<{ customDomain: string | null; customDomainVerified: boolean; domainVerificationToken: string | null; cnameTarget: string | null }>(`/workspaces/${slug}/custom-domain`, { domain, autoVerify });
  return res.data;
}

export async function verifyCustomDomain(slug: string): Promise<DomainVerificationResult> {
  const res = await http.post<DomainVerificationResult>(`/workspaces/${slug}/custom-domain/verify`);
  return res.data;
}

export async function recheckCustomDomain(slug: string): Promise<CustomDomainRecheckResult> {
  const res = await http.post<CustomDomainRecheckResult>(`/workspaces/${slug}/custom-domain/recheck`);
  return res.data;
}

/** The workspace's avatar style; null goes back to the installation's. */
/** Where the workspace's tickets open; null keeps the installation's. Returns what was saved. */
export async function setWorkspaceTicketOpenMode(slug: string, ticketOpenMode: string | null): Promise<string | null> {
  const res = await http.patch<{ ticketOpenMode?: string | null }>(`/workspaces/${slug}/ticket-open-mode`, { ticketOpenMode });
  return res.data.ticketOpenMode ?? null;
}

/** How many days after it is resolved the customer writing reopens a ticket. Returns what was saved. */
export async function setWorkspaceReopenWindow(slug: string, days: number): Promise<number> {
  const res = await http.patch<{ reopenWindowDays: number }>(`/workspaces/${slug}/reopen-window`, { days });
  return res.data.reopenWindowDays;
}

export async function setWorkspaceAvatarStyle(slug: string, avatarStyle: string | null): Promise<string | null> {
  const res = await http.patch<{ avatarStyle?: string | null }>(`/workspaces/${slug}/branding`, { avatarStyle });
  return res.data.avatarStyle ?? null;
}

export async function setBranding(slug: string, data: { appName?: string | null; appSubtitle?: string | null }): Promise<{ appName: string | null; appSubtitle: string | null }> {
  const res = await http.patch<{ appName: string | null; appSubtitle: string | null }>(`/workspaces/${slug}/branding`, data);
  return res.data;
}

export async function uploadLogo(slug: string, file: File): Promise<{ logo: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await http.post<{ logo: string }>(`/workspaces/${slug}/branding/logo`, formData);
  return res.data;
}

export async function deleteLogo(slug: string): Promise<void> {
  await http.delete(`/workspaces/${slug}/branding/logo`);
}

export async function uploadIcon(slug: string, file: File): Promise<{ icon: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await http.post<{ icon: string }>(`/workspaces/${slug}/branding/icon`, formData);
  return res.data;
}

export async function deleteIcon(slug: string): Promise<void> {
  await http.delete(`/workspaces/${slug}/branding/icon`);
}

/** How the workspace shows its ticket references, with a sample reference in that format. */
export interface TicketReferenceSettings {
  style: "sequential" | "random";
  prefix: string;
  /** Whether new tickets carry their organization's reference after the prefix; older servers do not send it. */
  includeOrganization?: boolean;
  example: string;
  /** The example with a sample organization reference (TK-ABC-000042), when it is included. */
  organizationExample?: string | null;
  /** Tickets whose reference a conversion would change; older servers do not send it. */
  toConvert?: number;
  /** Organizations with no reference yet, of how many, and their tickets; older servers do not send it. */
  organizationsWithoutReference?: { count: number; total: number; tickets: number };
}

export async function getTicketReference(slug: string): Promise<TicketReferenceSettings> {
  return (await http.get<TicketReferenceSettings>(`/workspaces/${slug}/ticket-reference`)).data;
}

export interface TicketReferenceChanges {
  style?: string;
  prefix?: string;
  includeOrganization?: boolean;
}

/**
 * Saves the format. With `convert` and the workspace's name typed, the existing tickets take it
 * too, in the same transaction, and the answer says how many were converted.
 */
export async function updateTicketReference(
  slug: string,
  body: TicketReferenceChanges & { convert?: boolean; confirmName?: string },
): Promise<TicketReferenceSettings & { converted?: number }> {
  return (await http.patch<TicketReferenceSettings & { converted?: number }>(`/workspaces/${slug}/ticket-reference`, body)).data;
}

/** How many existing tickets would change with a format not saved yet; nothing is saved. */
export async function countTicketReferencesToConvert(slug: string, changes: TicketReferenceChanges): Promise<number> {
  const params = { style: changes.style, prefix: changes.prefix, includeOrganization: changes.includeOrganization === undefined ? undefined : String(changes.includeOrganization) };
  return (await http.get<{ toConvert: number }>(`/workspaces/${slug}/ticket-reference/to-convert`, { params })).data.toConvert;
}

/** Gives every existing ticket a reference in the current format; confirmed with the workspace name. */
export async function convertTicketReferences(slug: string, confirmName: string): Promise<{ converted: number }> {
  return (await http.post<{ converted: number }>(`/workspaces/${slug}/ticket-reference/convert`, { confirmName })).data;
}

/** A member as the workspace's admin edits them, with what may be changed. */
export interface MemberDetail {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  role: string;
  organizationId: string | null;
  emailsDisabled: boolean;
  /** The kinds of customer email the workspace stops for them (a contact). */
  mutedCustomerNotices: CustomerNoticeKind[];
  /** The team's notes about them, for the team only. */
  notes: string | null;
  emailsDisabledReason: EmailsDisabledReason | null;
  /** Suspended in this workspace: no access and no emails from it until let back in. */
  suspended: boolean;
  autoCreated: boolean;
  isSystemAdmin: boolean;
  joinedAt: string | null;
  signupMethod: SignupMethod | null;
  signupSource: SignupSourceInfo | null;
  otherWorkspaces: number;
  preferences: PreferenceValues;
  canEditName: boolean;
  /** Why their preferences and sign-in email are not the workspace's to change; null when they are. */
  lockReason: PersonLockReason | null;
  canEditPreferences: boolean;
}

/** Why a workspace's admins may not change someone's own settings. */
export type PersonLockReason = "other-workspaces" | "workspace-admin" | "system-admin";

/** Suspends a member in this workspace, or lets them back in. */
export async function setMemberSuspended(slug: string, userId: string, suspended: boolean): Promise<boolean> {
  const res = await http.patch<{ suspended: boolean }>(`/workspaces/${slug}/members/${userId}/suspended`, { suspended });
  return res.data.suspended;
}

/** Which kinds of customer email the workspace stops for a contact. */
export async function setMemberCustomerEmails(slug: string, userId: string, muted: CustomerNoticeKind[]): Promise<CustomerNoticeKind[]> {
  const res = await http.patch<{ mutedCustomerNotices: CustomerNoticeKind[] }>(`/workspaces/${slug}/members/${userId}/customer-emails`, { muted });
  return res.data.mutedCustomerNotices;
}

/** The team's notes about a member; empty clears them. */
export async function updateMemberNotes(slug: string, userId: string, notes: string): Promise<string | null> {
  const res = await http.patch<{ notes: string | null }>(`/workspaces/${slug}/members/${userId}/notes`, { notes });
  return res.data.notes;
}

/** Emails the member the link to set a new password. */
export async function sendMemberPasswordReset(slug: string, userId: string): Promise<boolean> {
  const res = await http.post<{ sent: boolean }>(`/workspaces/${slug}/members/${userId}/password-reset`);
  return !!res.data?.sent;
}

/** Signs the member out everywhere. */
export async function revokeMemberSessions(slug: string, userId: string): Promise<void> {
  await http.post(`/workspaces/${slug}/members/${userId}/sessions/revoke`);
}

/** A member's sign-in email: their old address is told and their sessions end. */
export async function changeMemberEmail(slug: string, userId: string, email: string): Promise<string> {
  const res = await http.patch<{ email: string }>(`/workspaces/${slug}/members/${userId}/email`, { email });
  return res.data.email;
}

export async function getMemberDetail(slug: string, userId: string): Promise<MemberDetail> {
  const res = await http.get<MemberDetail>(`/workspaces/${slug}/members/${userId}`);
  return res.data;
}

/** A member's own preferences: only someone this workspace alone has, and not as an admin. */
export async function updateMemberPreferences(slug: string, userId: string, preferences: Partial<PreferenceValues>): Promise<PreferenceValues> {
  const res = await http.patch<PreferenceValues>(`/workspaces/${slug}/members/${userId}/preferences`, preferences);
  return res.data;
}
