import { useEffect, useState } from "react";
import clsx from "clsx";
import { Link, useParams } from "react-router";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import { getDateRange } from "../domain/get-date-range";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import useTranslation from "@modules/app/i18n/useTranslation";
import DateRangeSelector from "../components/DateRangeSelector";
import TicketsByStatusChart from "../components/TicketsByStatusChart";
import StatTiles from "../components/StatTiles";
import TrendCard from "../components/TrendCard";
import StatsTicketsTable from "../components/StatsTicketsTable";
import { formatCsat, formatHours } from "../domain/stat-format";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import { UserStatsData, getUserStats } from "../services/user-stats.service";
import useUser from "@modules/user/hooks/useUser";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";

export default function UserStatsPage() {
  const { userId } = useParams();
  const workspaceSlug = useWorkspaceSlug();
  const { user } = useUser();
  // My own stats have no id in the address; the table lists my tickets all the same
  const listUserId = userId ?? user?.id;
  const { t, tEnum } = useTranslation();
  const { can } = usePermissions(workspaceSlug);
  const [preset, setPreset] = useState("30d");
  const [dateField, setDateField] = useState<"received" | "sent">("received");
  const [data, setData] = useState<UserStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [ticketView, setTicketView] = useState<"assigned" | "reported">("assigned");

  useEffect(() => {
    if (!workspaceSlug) return;
    setLoading(true);
    const { dateFrom, dateTo } = getDateRange(preset);
    getUserStats(workspaceSlug, dateFrom, dateTo, userId, dateField)
      .then(setData)
      .finally(() => setLoading(false));
  }, [workspaceSlug, preset, userId, dateField]);

  const roleColor = (r: string) => {
    if (r === "admin") return "primary" as const;
    if (r === "agent") return "blue" as const;
    return "gray" as const;
  };

  const range = getDateRange(preset);
  const isReporter = data?.isReporter ?? false;
  const title = userId
    ? t("stats.userPerformance")
    : isReporter
      ? t("stats.myTickets")
      : t("stats.myPerformance");
  const targetUser = data?.user;

  return (
    <div className="w-full max-w-[80rem] mx-auto">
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
          {/* Back to their page, to change what this counts (role, departments, teams…) */}
          {userId && workspaceSlug && can(P.WORKSPACE_MEMBERS_MANAGE) && (
            <Link to={workspacePath(workspaceSlug, `members/${userId}`)} className="text-sm text-primary hover:underline whitespace-nowrap">
              {t("members.editMember")}
            </Link>
          )}
          <DateRangeSelector selected={preset} onChange={setPreset} />
        </div>
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-12">
          <Spinner width={24} />
        </div>
      ) : !data ? (
        <p className="text-sm text-muted text-center py-12">{t("reports.noData")}</p>
      ) : (
        // While another period loads, the page keeps what it showed instead of jumping to a spinner
        <div className={clsx("space-y-4 transition-opacity", loading && "opacity-50")} aria-busy={loading}>
          {/* Overview Cards */}
          <StatTiles tiles={isReporter ? [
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
            ]} />

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tickets by Status */}
            <TicketsByStatusChart
              data={data.ticketsByStatus}
              title={isReporter ? t("stats.yourTicketsByStatus") : t("stats.yourAssignedTickets")}
            />

            {/* Resolution Trend / Creation Trend */}
            <TrendCard
              title={isReporter ? t("stats.creationTrend") : t("stats.resolutionTrend")}
              seriesName={isReporter ? t("stats.ticketsCreated") : t("reports.resolved")}
              data={data.resolutionTrend}
              color={isReporter ? "in" : "done"}
              from={range.dateFrom ? new Date(range.dateFrom) : null}
              to={new Date()}
            />
          </div>

          {/* Tickets Table */}
          {listUserId && workspaceSlug && (
            <StatsTicketsTable
              workspaceSlug={workspaceSlug}
              filter={isReporter || ticketView === "reported"
                ? { reporterId: listUserId }
                // As the cards count: what is assigned to them, not what a team of theirs has
                : { assigneeId: listUserId, assignedDirectly: true }}
              title={isReporter || ticketView === "reported" ? t("stats.reportedTickets") : t("stats.assignedTickets")}
              controls={!isReporter && (
                <select
                  value={ticketView}
                  onChange={(e) => setTicketView(e.target.value as "assigned" | "reported")}
                  className="text-sm bg-surface border border-border-card rounded px-2 py-1 text-body cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-500"
                >
                  <option value="assigned">{t("stats.viewAssigned")}</option>
                  <option value="reported">{t("stats.viewReported")}</option>
                </select>
              )}
            />
          )}
        </div>
      )}
    </div>
  );
}
