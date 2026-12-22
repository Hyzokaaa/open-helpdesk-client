import { http } from "@modules/app/modules/http/domain/http";

export interface ReportOverview {
  openTickets: number;
  resolvedThisPeriod: number;
  avgResolutionTimeHours: number | null;
  avgFirstResponseTimeHours: number | null;
  csatScore: number | null;
  csatResponseCount: number;
  slaFirstResponseMet: number | null;
  slaResolutionMet: number | null;
}

/** A slice of a "by status" chart: one workspace status, read in each person's language. */
export interface TicketsByStatusRow {
  statusId: string;
  status: string;
  name: string;
  translations?: Record<string, string>;
  color: string;
  count: number;
}

export interface ReportData {
  overview: ReportOverview;
  ticketsOverTime: { date: string; created: number; resolved: number }[];
  ticketsByStatus: TicketsByStatusRow[];
  ticketsByPriority: { priority: string; count: number }[];
  ticketsByCategory: { category: string; translations?: Record<string, string>; count: number }[];
  topAgents: { resolvedById: string; name: string; resolved: number }[];
  /** Each team's tickets: open now, and resolved in the period; missing on older servers. */
  ticketsByTeam?: { teamId: string; name: string; open: number; resolved: number }[];
  ticketsByOrganization: { organizationId: string; name: string; count: number }[];
  csatBreakdown: { rating: string; count: number }[];
}

function buildDateParams(dateFrom: string, dateTo: string): string {
  const parts: string[] = [];
  if (dateFrom) parts.push(`dateFrom=${dateFrom}`);
  if (dateTo) parts.push(`dateTo=${dateTo}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export async function getReport(
  workspaceSlug: string,
  dateFrom: string,
  dateTo: string,
  options?: { silent?: boolean },
): Promise<ReportData> {
  const res = await http.get<ReportData>(
    `/workspaces/${workspaceSlug}/reports${buildDateParams(dateFrom, dateTo)}`,
    options?.silent ? { headers: { 'X-Silent-Errors': 'true' } } : undefined,
  );
  return res.data;
}
