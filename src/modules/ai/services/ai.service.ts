import { http } from "@modules/app/modules/http/domain/http";

/** Backend limit (ai-request-limits.ts): longer text is rejected with a 400. */
export const AI_TEXT_MAX_LENGTH = 20000;

/** A rewrite or translation the AI made of a ticket's description: its asker's alone unless shared with the agents. */
export interface TicketAiResult {
  id: string;
  kind: "improve" | "translate";
  /** The language code of a translation; null for an improvement. */
  language: string | null;
  result: string;
  shared: boolean;
  /** Whether the one reading it asked for it: only they can share it or take it back. */
  mine: boolean;
  /** Who asked for it; null for results from before they had an owner. */
  userId: string | null;
  createdAt: string | null;
}

/** Improves or translates the ticket's description as it is now; one already made of it comes back without asking the AI. */
export async function requestTicketAiResult(
  workspaceSlug: string, ticketId: string, kind: TicketAiResult["kind"], language?: string,
): Promise<TicketAiResult & { reused: boolean }> {
  const res = await http.post<TicketAiResult & { reused: boolean }>("/ai/ticket-results", { workspaceSlug, ticketId, kind, language });
  return res.data;
}

export async function listTicketAiResults(workspaceSlug: string, ticketId: string): Promise<TicketAiResult[]> {
  const res = await http.get<TicketAiResult[]>(`/workspaces/${workspaceSlug}/tickets/${ticketId}/ai-results`);
  return res.data;
}

export async function shareTicketAiResult(workspaceSlug: string, ticketId: string, resultId: string, shared: boolean): Promise<void> {
  await http.patch(`/workspaces/${workspaceSlug}/tickets/${ticketId}/ai-results/${resultId}`, { shared });
}

export async function removeTicketAiResult(workspaceSlug: string, ticketId: string, resultId: string): Promise<void> {
  await http.delete(`/workspaces/${workspaceSlug}/tickets/${ticketId}/ai-results/${resultId}`);
}
