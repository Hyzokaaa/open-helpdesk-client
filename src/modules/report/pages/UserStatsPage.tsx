import { lazy, Suspense, useEffect, useState } from "react";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import { useParams } from "react-router";
import { getDateRange } from "../domain/get-date-range";
import clsx from "clsx";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import DateRangeSelector from "../components/DateRangeSelector";
import TicketsByStatusChart from "../components/TicketsByStatusChart";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import { UserStatsData, getUserStats } from "../services/user-stats.service";
import { listTickets, type TicketListItem } from "@modules/ticket/services/ticket.service";
import TicketStatusBadge from "@modules/ticket-status/components/TicketStatusBadge";
import { useTicketStatuses } from "@modules/ticket-status/hooks/useTicketStatuses";
import { filterableStatuses, statusOf, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import PageLoader from "@modules/shared/components/PageLoader/PageLoader";
import useUser from "@modules/user/hooks/useUser";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
// Opened in a sheet over the stats, as from the ticket list
const TicketDetailPage = lazy(() => import("@modules/ticket/pages/TicketDetailPage"));

/** The person's tickets table: every column sorts by its own key. */
const TICKET_COLUMNS: TableColumn[] = [
  { key: "ticketNumber", labelKey: "tickets.col.number" },
  { key: "name", labelKey: "tickets.col.name", hideable: false },
  { key: "status", labelKey: "tickets.col.status" },
  { key: "priority", labelKey: "tickets.col.priority" },
  { key: "createdAt", labelKey: "tickets.col.created" },
];

const CARD_BORDERS = [
  "border-l-green-500",
  "border-l-cyan-500",
  "border-l-blue-500",
  "border-l-amber-500",
  "border-l-purple-500",
  "border-l-pink-500",
];

export default function UserStatsPage() {
  const { userId } = useParams();
  const workspaceSlug = useWorkspaceSlug();
  const { user } = useUser();
  // My own stats have no id in the address; the table lists my tickets all the same
  const listUserId = userId ?? user?.id;
  const [openTicketId, setOpenTicketId] = useState<string | null>(null);
  const [ticketDirty, setTicketDirty] = useState(false);
  const [ticketsKey, setTicketsKey] = useState(0);
  // A ticket changed in the sheet reloads the table, so its status reads right
  const closeTicket = () => {
    if (ticketDirty) setTicketsKey((k) => k + 1);
    setOpenTicketId(null);
    setTicketDirty(false);
  };
  const { t, tEnum, lang } = useTranslation();
  const ticketStatuses = useTicketStatuses(workspaceSlug);
  const formatDate = useFormatDate();
  const [preset, setPreset] = useState("30d");
  const [dateField, setDateField] = useState<"received" | "sent">("received");
  const [data, setData] = useState<UserStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [ticketPage, setTicketPage] = useState(1);
  const [ticketTotal, setTicketTotal] = useState(0);
  const [ticketSortBy, setTicketSortBy] = useState("createdAt");
  const [ticketSortOrder, setTicketSortOrder] = useState<"ASC" | "DESC">("DESC");
  const [ticketStatus, setTicketStatus] = useState("");
  const [ticketView, setTicketView] = useState<"assigned" | "reported">("assigned");

  const table = useTableLayout("report.user-stats", TICKET_COLUMNS);

  const toggleTicketSort = (key: string) => {
    if (ticketSortBy === key) {
      setTicketSortOrder((o) => (o === "ASC" ? "DESC" : "ASC"));
    } else {
      setTicketSortBy(key);
      setTicketSortOrder("ASC");
    }
    setTicketPage(1);
  };

  useEffect(() => {
    if (!workspaceSlug) return;
    setLoading(true);
    const { dateFrom, dateTo } = getDateRange(preset);
    getUserStats(workspaceSlug, dateFrom, dateTo, userId, dateField)
      .then(setData)
      .finally(() => setLoading(false));
  }, [workspaceSlug, preset, userId, dateField]);

  useEffect(() => {
    if (!workspaceSlug || !listUserId || !data) return;
    const filter = data.isReporter
      ? { reporterId: listUserId }
      : ticketView === "reported"
        ? { reporterId: listUserId }
        : { assigneeId: listUserId };
    listTickets(workspaceSlug, {
      ...filter,
      ...(ticketStatus ? { statusIds: [ticketStatus] } : {}),
      page: ticketPage, limit: 10, sortBy: ticketSortBy, sortOrder: ticketSortOrder,
    }).then((res) => { setTickets(res.items); setTicketTotal(res.total); });
  }, [workspaceSlug, listUserId, data?.isReporter, ticketPage, ticketSortBy, ticketSortOrder, ticketStatus, ticketView, ticketsKey]);

  const formatHours = (hours: number | null) => {
    if (hours === null) return "N/A";
    if (hours < 1) return `${Math.round(hours * 60)}m`;
    if (hours < 24) return `${hours.toFixed(1)}h`;
    return `${(hours / 24).toFixed(1)}d`;
  };

  const formatCsat = (score: number | null) => {
    if (score === null) return "N/A";
    return `${Math.round(score)}%`;
  };

  const roleColor = (r: string) => {
    if (r === "admin") return "primary" as const;
    if (r === "agent") return "blue" as const;
    return "gray" as const;
  };

  const isReporter = data?.isReporter ?? false;
  const title = userId
    ? t("stats.userPerformance")
    : isReporter
      ? t("stats.myTickets")
      : t("stats.myPerformance");
  const targetUser = data?.user;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          {targetUser && (
            <UserAvatar
              avatarUrl={targetUser.avatarUrl}
              userId={listUserId}
              firstName={targetUser.firstName}
              lastName={targetUser.lastName}
              team={isTeamRole(targetUser.role)}
              size="lg"
              className="!w-10 !h-10 !text-sm"
            />
          )}
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-body-bold text-heading">
                {targetUser ? `${targetUser.firstName} ${targetUser.lastName}` : title}
              </h2>
              {targetUser && (
                <StatusBadge label={tEnum("role", targetUser.role)} color={roleColor(targetUser.role)} size="xs" />
              )}
            </div>
            {targetUser && (
              <p className="text-xs text-muted">{targetUser.email}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {data?.isReporter && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted whitespace-nowrap">{t("stats.dateBy")}</span>
              <select
                value={dateField}
                onChange={(e) => setDateField(e.target.value as "received" | "sent")}
                className="text-sm bg-surface border border-border-card rounded px-2 py-1 text-body cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="received">{t("stats.dateImport")}</option>
                <option value="sent">{t("stats.dateEmail")}</option>
              </select>
            </div>
          )}
          <DateRangeSelector selected={preset} onChange={setPreset} />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner width={24} />
        </div>
      ) : !data ? (
        <p className="text-sm text-muted text-center py-12">{t("reports.noData")}</p>
      ) : (
        <div className="space-y-4">
          {/* Overview Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {(isReporter ? [
              { label: t("stats.ticketsCreated"), value: data.overview.ticketsCreated ?? 0, desc: t("stats.ticketsCreatedDesc") },
              { label: t("stats.ticketsResolved"), value: data.overview.ticketsResolved ?? 0, desc: t("stats.ticketsResolvedDesc") },
              { label: t("stats.ticketsPending"), value: data.overview.ticketsPending ?? 0, desc: t("stats.ticketsPendingDesc") },
              { label: t("reports.avgResolution"), value: formatHours(data.overview.avgResolutionTimeHours), desc: t("stats.reporterAvgResolutionDesc") },
              { label: t("stats.csatGiven"), value: formatCsat(data.overview.csatGiven ?? null), desc: t("stats.csatGivenDesc") },
            ] : [
              { label: t("stats.resolvedTotal"), value: data.overview.resolvedTotal, desc: t("stats.resolvedTotalDesc"), sub: `${data.overview.resolvedPeriod} ${t("stats.thisPeriod")}` },
              { label: t("stats.totalAssigned"), value: data.overview.totalAssigned, desc: t("stats.totalAssignedDesc") },
              { label: t("stats.activeTickets"), value: data.overview.activeTickets, desc: t("stats.activeTicketsDesc") },
              { label: t("reports.avgResolution"), value: formatHours(data.overview.avgResolutionTimeHours), desc: t("stats.avgResolutionDesc") },
              { label: t("reports.avgFirstResponse"), value: formatHours(data.overview.avgFirstResponseTimeHours), desc: t("stats.avgFirstResponseDesc") },
              { label: t("reports.csatScore"), value: formatCsat(data.overview.csatScore), desc: t("stats.csatDesc"), sub: data.overview.csatResponseCount > 0 ? `${data.overview.csatResponseCount} ${t("reports.csatResponses")}` : undefined },
            ]).map((c, i) => (
              <div
                key={c.label}
                className={`bg-surface border border-border-card border-l-[3px] ${CARD_BORDERS[i]} rounded-xl p-4 shadow-sm`}
              >
                <p className="text-3xl font-body-bold text-heading">{c.value}</p>
                <p className="text-xs font-body-medium text-muted uppercase tracking-wide mt-1">{c.label}</p>
                <p className="text-xs text-muted mt-0.5">{c.desc}</p>
                {"sub" in c && c.sub && <p className="text-exs text-subtle mt-0.5">{c.sub}</p>}
              </div>
            ))}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tickets by Status */}
            <TicketsByStatusChart
              data={data.ticketsByStatus}
              title={isReporter ? t("stats.yourTicketsByStatus") : t("stats.yourAssignedTickets")}
            />

            {/* Resolution Trend / Creation Trend */}
            <div className="bg-surface border border-border-card rounded-xl p-4 shadow-sm">
              <p className="text-sm font-semibold text-heading mb-3">
                {isReporter ? t("stats.creationTrend") : t("stats.resolutionTrend")}
              </p>
              {data.resolutionTrend.length === 0 ? (
                <p className="text-sm text-muted text-center py-10">{t("reports.noData")}</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={data.resolutionTrend}>
                    <defs>
                      <linearGradient id="colorUserResolved" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.1} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-card, #e5e7eb)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickCount={4} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      stroke="#10b981"
                      fill="url(#colorUserResolved)"
                      name={isReporter ? t("stats.ticketsCreated") : t("reports.resolved")}
                      strokeWidth={2}
                      dot={data.resolutionTrend.length <= 3 ? { r: 4 } : false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Tickets Table */}
          {listUserId && (
            <div className="bg-surface border border-border-card rounded-xl shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-border-card flex items-center justify-between">
                <p className="text-sm font-semibold text-heading">
                  {isReporter
                    ? t("stats.reportedTickets")
                    : ticketView === "reported"
                      ? t("stats.reportedTickets")
                      : t("stats.assignedTickets")} ({ticketTotal})
                </p>
                <div className="flex items-center gap-2">
                {!isReporter && (
                  <select
                    value={ticketView}
                    onChange={(e) => { setTicketView(e.target.value as "assigned" | "reported"); setTicketPage(1); }}
                    className="text-sm bg-surface border border-border-card rounded px-2 py-1 text-body cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-500"
                  >
                    <option value="assigned">{t("stats.viewAssigned")}</option>
                    <option value="reported">{t("stats.viewReported")}</option>
                  </select>
                )}
                <select
                  value={ticketStatus}
                  onChange={(e) => { setTicketStatus(e.target.value); setTicketPage(1); }}
                  className="text-sm bg-surface border border-border-card rounded px-2 py-1 text-body cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-500"
                >
                  <option value="">{t("tickets.allStatuses")}</option>
                  {filterableStatuses(ticketStatuses.statuses).map((s) => (
                    <option key={s.id} value={s.id}>{ticketStatusLabel(s, t as (key: string) => string, lang)}</option>
                  ))}
                </select>
                </div>
              </div>
              {/* Scrolls on its own, so wider columns never push the card's heading and pagination */}
              <div className="overflow-x-auto">
              <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full table-fixed", table.tableClassName)}>
                <thead>
                  <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                    {(col) => (
                      <ColumnHeader
                        key={col.key}
                        layout={table.headerProps(col.key)}
                        field={col.key}
                        sort={{ by: ticketSortBy, order: ticketSortOrder === "ASC" ? "asc" : "desc" }}
                        onSort={toggleTicketSort}
                      >
                        {t(col.labelKey)}
                      </ColumnHeader>
                    )}
                  </LayoutHeaderRow>
                </thead>
                <tbody>
                  {tickets.length === 0 && (
                    <tr><td colSpan={table.columns.length + 1} className="px-4 py-8 text-center text-sm text-muted">{t("stats.noTickets")}</td></tr>
                  )}
                  {tickets.map((tk) => (
                    <tr
                      key={tk.id}
                      className="border-b border-border-row hover:bg-surface-hover cursor-pointer transition-colors"
                      onClick={() => setOpenTicketId(tk.id)}
                    >
                      {table.columns.map((col) => (
                        <td key={col.key} className="px-4 py-2">
                          {col.key === "ticketNumber" && <span className="text-xs text-muted">{tk.ticketNumber}</span>}
                          {col.key === "name" && <span className="text-sm text-heading block truncate">{tk.name}</span>}
                          {col.key === "status" && <TicketStatusBadge status={statusOf(tk, ticketStatuses.byId)} size="xs" />}
                          {col.key === "priority" && <StatusBadge label={tEnum("priority", tk.priority)} color={tk.priority === "urgent" ? "red" : tk.priority === "high" ? "yellow" : "gray"} size="xs" />}
                          {col.key === "createdAt" && <span className="text-xs text-muted">{tk.createdAt ? formatDate(tk.createdAt) : "—"}</span>}
                        </td>
                      ))}
                      <td />
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              <Pagination page={ticketPage} total={ticketTotal} limit={10} onPageChange={setTicketPage} noun={t("pagination.tickets")} />
            </div>
          )}
        </div>
      )}

      {openTicketId && workspaceSlug && (
        <Sheet closeLabel={t("common.close")} hideClose onClose={closeTicket}>
          <Suspense fallback={<PageLoader fullScreen={false} />}>
            <TicketDetailPage
              workspaceSlugProp={workspaceSlug}
              ticketIdProp={openTicketId}
              onClose={closeTicket}
              onDirtyChange={setTicketDirty}
            />
          </Suspense>
        </Sheet>
      )}
    </div>
  );
}
