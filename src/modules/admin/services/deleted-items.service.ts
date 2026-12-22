import { http } from "@modules/app/modules/http/domain/http";

/** What can be deleted and brought back by a system administrator (workspaces have their own page). */
export type DeletedItemKind = "ticket" | "project" | "department" | "team" | "organization";

export const DELETED_ITEM_KINDS: DeletedItemKind[] = ["ticket", "project", "department", "team", "organization"];

export interface PersonSummary {
  id: string;
  firstName: string;
  lastName: string;
}

/** A person as lists show them; null when nobody is known. */
export const personName = (p: PersonSummary | null) => (p ? `${p.firstName} ${p.lastName}`.trim() : null);

export interface DeletedItem {
  kind: DeletedItemKind;
  id: string;
  name: string;
  reference: string | null;
  deletedAt: string;
  /** Who deleted it, as the audit log says; null when it no longer does */
  deletedBy: PersonSummary | null;
  workspace: { id: string; name: string; slug: string };
}

export interface DeletedItemsPage {
  items: DeletedItem[];
  total: number;
  page: number;
  limit: number;
}

export interface DeletedTicket {
  id: string;
  reference: string;
  name: string;
  description: string;
  status: string;
  priority: string;
  createdAt: string | null;
  deletedAt: string;
  deletedBy: PersonSummary | null;
  reporter: PersonSummary | null;
  /** The agents it was assigned to directly. */
  assignees: PersonSummary[];
  workspace: { id: string; name: string; slug: string };
  comments: { id: string; content: string; author: PersonSummary | null; createdAt: string | null; internal?: boolean }[];
  attachments: { id: string; originalName: string; mimeType: string; size: number; commentId: string | null }[];
}

export interface DeletedItemsSettings {
  /** Days a deleted item is kept before it is erased for good; null keeps it until restored */
  retentionDays: number | null;
  minDays: number;
  maxDays: number;
  nextRunAt: string;
}

export async function listDeletedItems(params: {
  kind: DeletedItemKind;
  workspaceId?: string;
  search?: string;
  page: number;
  limit: number;
}): Promise<DeletedItemsPage> {
  const res = await http.get<DeletedItemsPage>("/admin/deleted-items", { params });
  return res.data;
}

export async function getDeletedTicket(id: string): Promise<DeletedTicket> {
  const res = await http.get<DeletedTicket>(`/admin/deleted-items/ticket/${id}`);
  return res.data;
}

export async function restoreDeletedItem(kind: DeletedItemKind, id: string): Promise<{ id: string; kind: DeletedItemKind; workspaceSlug: string }> {
  const res = await http.post(`/admin/deleted-items/${kind}/${id}/restore`);
  return res.data;
}

export async function getDeletedItemsSettings(): Promise<DeletedItemsSettings> {
  const res = await http.get<DeletedItemsSettings>("/admin/deleted-items/settings");
  return res.data;
}

export async function updateDeletedItemsSettings(retentionDays: number | null): Promise<DeletedItemsSettings> {
  const res = await http.put<DeletedItemsSettings>("/admin/deleted-items/settings", { retentionDays });
  return res.data;
}
