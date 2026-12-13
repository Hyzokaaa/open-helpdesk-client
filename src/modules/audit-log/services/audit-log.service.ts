import { http } from "@modules/app/modules/http/domain/http";
import { PaginatedResult } from "@modules/shared/domain/pagination-result";

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  userId: string | null;
  userName?: string | null;
  workspaceId: string | null;
  /** The workspace's slug, in the system log, so its entries can link inside it. */
  workspaceSlug?: string | null;
  category: string;
  level: string;
  source: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

/** Someone who acted in the workspace, as the audit log names them, also once they left. */
export interface AuditActor {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  /** Their role in the workspace now; null when they are not a member. */
  role: string | null;
  isMember: boolean;
  isSystemAdmin: boolean;
}

/** A page of the log with the people who acted on it, by id. Missing on older servers. */
export interface AuditLogPage extends PaginatedResult<AuditLogItem> {
  actors?: Record<string, AuditActor>;
}

export interface AuditLogFilters {
  actions?: string[];
  entityTypes?: string[];
  entityId?: string;
  categories?: string[];
  levels?: string[];
  sources?: string[];
  userIds?: string[];
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  sortOrder?: "ASC" | "DESC";
  page?: number;
  limit?: number;
}

function applyFilters(params: URLSearchParams, filters: AuditLogFilters): void {
  if (filters.actions?.length) params.set("actions", filters.actions.join(","));
  if (filters.entityTypes?.length) params.set("entityTypes", filters.entityTypes.join(","));
  if (filters.entityId) params.set("entityId", filters.entityId);
  if (filters.categories?.length) params.set("categories", filters.categories.join(","));
  if (filters.levels?.length) params.set("levels", filters.levels.join(","));
  if (filters.sources?.length) params.set("sources", filters.sources.join(","));
  if (filters.userIds?.length) params.set("userIds", filters.userIds.join(","));
  if (filters.search) params.set("search", filters.search);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.sortOrder) params.set("sortOrder", filters.sortOrder);
  params.set("page", String(filters.page ?? 1));
  params.set("limit", String(filters.limit ?? 20));
}

export async function listAuditLog(
  workspaceSlug: string,
  filters: AuditLogFilters = {},
  options?: { silent?: boolean },
): Promise<AuditLogPage> {
  const params = new URLSearchParams();
  applyFilters(params, filters);

  const res = await http.get<AuditLogPage>(
    `/workspaces/${workspaceSlug}/audit-log?${params}`,
    options?.silent ? { headers: { 'X-Silent-Errors': 'true' } } : undefined,
  );
  return res.data;
}

/** Who acted in the workspace matching what was typed (the first ones with nothing typed), for the person filter. */
export async function lookupAuditActors(workspaceSlug: string, q: string): Promise<AuditActor[]> {
  const res = await http.get<AuditActor[]>(`/workspaces/${workspaceSlug}/audit-log/actors`, { params: { q: q || undefined } });
  return res.data;
}

/** The activity of one ticket, open to whoever can see the ticket, not only to audit log readers */
export async function listTicketActivity(
  workspaceSlug: string,
  ticketId: string,
): Promise<AuditLogItem[]> {
  const res = await http.get<AuditLogItem[]>(
    `/workspaces/${workspaceSlug}/tickets/${ticketId}/activity`,
    { headers: { 'X-Silent-Errors': 'true' } },
  );
  return res.data;
}

export async function listAllAuditLog(
  filters: AuditLogFilters = {},
): Promise<PaginatedResult<AuditLogItem>> {
  const params = new URLSearchParams();
  applyFilters(params, filters);

  const res = await http.get<PaginatedResult<AuditLogItem>>(
    `/admin/audit-log?${params}`,
  );
  return res.data;
}

/** Days per audit category; null keeps the category forever. */
export type RetentionDays = Record<string, number | null>;

interface RetentionLimits {
  categories: string[];
  defaults: RetentionDays;
  minDays: number;
  maxDays: number;
  /** When expired entries are next deleted (ISO), whether or not deletion is on. */
  nextRunAt: string;
}

export interface InstallationRetention extends RetentionLimits {
  enabled: boolean;
  days: RetentionDays;
}

export interface WorkspaceRetention extends RetentionLimits {
  installation: { enabled: boolean; days: RetentionDays };
  /** What this workspace keeps longer than the installation. */
  overrides: RetentionDays;
  effective: RetentionDays;
}

export async function getInstallationRetention(): Promise<InstallationRetention> {
  return (await http.get<InstallationRetention>("/admin/audit-retention")).data;
}

export async function updateInstallationRetention(body: { enabled: boolean; days: RetentionDays }): Promise<InstallationRetention> {
  return (await http.put<InstallationRetention>("/admin/audit-retention", body)).data;
}

export async function getWorkspaceRetention(slug: string): Promise<WorkspaceRetention> {
  return (await http.get<WorkspaceRetention>(`/workspaces/${slug}/audit-retention`)).data;
}

export async function updateWorkspaceRetention(slug: string, days: RetentionDays): Promise<WorkspaceRetention> {
  return (await http.put<WorkspaceRetention>(`/workspaces/${slug}/audit-retention`, { days })).data;
}
