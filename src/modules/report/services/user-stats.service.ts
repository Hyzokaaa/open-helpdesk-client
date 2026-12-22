import type { TicketsByStatusRow } from "./report.service";
import { http } from "@modules/app/modules/http/domain/http";

export interface UserStatsOverview {
  resolvedTotal: number;
  resolvedPeriod: number;
  totalAssigned: number;
  activeTickets: number;
  avgResolutionTimeHours: number | null;
  avgFirstResponseTimeHours: number | null;
  csatScore: number | null;
  csatResponseCount: number;
  ticketsCreated?: number;
  ticketsResolved?: number;
  ticketsPending?: number;
  csatGiven?: number | null;
}

export interface UserStatsUser {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  avatarUrl: string | null;
}

export interface UserStatsData {
  isReporter: boolean;
  user: UserStatsUser | null;
  overview: UserStatsOverview;
  ticketsByStatus: TicketsByStatusRow[];
  resolutionTrend: { date: string; resolved: number }[];
}

export async function getUserStats(
  workspaceSlug: string,
  dateFrom: string,
  dateTo: string,
  userId?: string,
  dateField?: "received" | "sent",
): Promise<UserStatsData> {
  const path = userId
    ? `/workspaces/${workspaceSlug}/stats/${userId}`
    : `/workspaces/${workspaceSlug}/stats/me`;
  const parts: string[] = [];
  if (dateFrom) parts.push(`dateFrom=${dateFrom}`);
  if (dateTo) parts.push(`dateTo=${dateTo}`);
  if (dateField) parts.push(`dateField=${dateField}`);
  const res = await http.get<UserStatsData>(`${path}${parts.length ? `?${parts.join("&")}` : ""}`);
  return res.data;
}

/** A team's statistics: the tickets assigned to it. */
export interface TeamStatsData {
  team: { id: string; name: string; description: string | null };
  overview: Pick<UserStatsOverview, "resolvedTotal" | "resolvedPeriod" | "totalAssigned" | "activeTickets" | "avgResolutionTimeHours" | "avgFirstResponseTimeHours" | "csatScore" | "csatResponseCount">;
  ticketsByStatus: TicketsByStatusRow[];
  resolutionTrend: { date: string; resolved: number }[];
}

export async function getTeamStats(workspaceSlug: string, teamId: string, dateFrom: string, dateTo: string): Promise<TeamStatsData> {
  const parts: string[] = [];
  if (dateFrom) parts.push(`dateFrom=${dateFrom}`);
  if (dateTo) parts.push(`dateTo=${dateTo}`);
  const res = await http.get<TeamStatsData>(`/workspaces/${workspaceSlug}/team-stats/${teamId}${parts.length ? `?${parts.join("&")}` : ""}`);
  return res.data;
}
