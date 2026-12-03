import { http } from "@modules/app/modules/http/domain/http";

/** What a status does; fixed when it is created. "waiting" stops the SLA clock. */
export type TicketStatusBehaviour = "open" | "pending" | "in-progress" | "waiting" | "resolved" | "discarded";

export interface TicketStatusDto {
  id: string;
  behaviour: TicketStatusBehaviour;
  /** As written, in `nameLanguage`; each person reads it with `ticketStatusLabel`. */
  name: string;
  nameLanguage?: string | null;
  /** What it is called in other languages: a built-in one until renamed; none for one an admin wrote. */
  translations?: Record<string, string>;
  /** A palette token (blue, green…). */
  color: string;
  position: number;
  isDefault: boolean;
  isActive: boolean;
  /** One the workspace started with: it can be renamed or deactivated, never deleted. */
  isSystem: boolean;
  /** Tickets on it, deleted ones included; only for those who manage the statuses. */
  ticketCount?: number;
}

export async function listTicketStatuses(slug: string): Promise<TicketStatusDto[]> {
  return (await http.get<TicketStatusDto[]>(`/workspaces/${slug}/ticket-statuses`)).data;
}

export async function createTicketStatus(
  slug: string,
  body: { behaviour: TicketStatusBehaviour; name: string; color: string },
): Promise<TicketStatusDto> {
  return (await http.post<TicketStatusDto>(`/workspaces/${slug}/ticket-statuses`, body)).data;
}

/** A null or empty name gives a status the workspace started with back its translated name. */
export async function updateTicketStatus(
  slug: string,
  id: string,
  body: { name?: string | null; color?: string; isDefault?: true },
): Promise<TicketStatusDto> {
  return (await http.patch<TicketStatusDto>(`/workspaces/${slug}/ticket-statuses/${id}`, body)).data;
}

/** The whole new order of the statuses listed, each once. */
export async function reorderTicketStatuses(slug: string, ids: string[]): Promise<TicketStatusDto[]> {
  return (await http.put<TicketStatusDto[]>(`/workspaces/${slug}/ticket-statuses/reorder`, { ids })).data;
}

export async function setTicketStatusActive(slug: string, id: string, active: boolean): Promise<TicketStatusDto> {
  const action = active ? "activate" : "deactivate";
  return (await http.post<TicketStatusDto>(`/workspaces/${slug}/ticket-statuses/${id}/${action}`)).data;
}

/** Takes it out of use. With `moveTo`, another active status of the same behaviour, its tickets move there; else they keep it. */
export async function deactivateTicketStatus(slug: string, id: string, moveTo?: string): Promise<TicketStatusDto & { moved: number }> {
  return (await http.post<TicketStatusDto & { moved: number }>(`/workspaces/${slug}/ticket-statuses/${id}/deactivate`, moveTo ? { moveTo } : {})).data;
}

/** A status in use needs `moveTo`: another active status of the same behaviour, which takes its tickets. */
export async function deleteTicketStatus(slug: string, id: string, moveTo?: string): Promise<{ moved: number }> {
  return (await http.delete<{ moved: number }>(`/workspaces/${slug}/ticket-statuses/${id}`, { params: moveTo ? { moveTo } : undefined })).data;
}
