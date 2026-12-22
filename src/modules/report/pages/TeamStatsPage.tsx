import { useEffect, useState } from "react";
import clsx from "clsx";
import { Link, useParams } from "react-router";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import useTranslation from "@modules/app/i18n/useTranslation";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import TeamIcon from "@modules/team/components/TeamIcon";
import DateRangeSelector from "../components/DateRangeSelector";
import TicketsByStatusChart from "../components/TicketsByStatusChart";
import StatTiles from "../components/StatTiles";
import TrendCard from "../components/TrendCard";
import StatsTicketsTable from "../components/StatsTicketsTable";
import { getDateRange } from "../domain/get-date-range";
import { formatCsat, formatHours } from "../domain/stat-format";
import { type TeamStatsData, getTeamStats } from "../services/user-stats.service";

/**
 * A team's statistics, laid out as an agent's: the tickets assigned to the team (one of two teams
 * counts for both), with a way to its page to edit it for whoever manages teams.
 */
export default function TeamStatsPage() {
  const { teamId = "" } = useParams();
  const workspaceSlug = useWorkspaceSlug();
  const { t } = useTranslation();
  const { can } = usePermissions(workspaceSlug);
  const [preset, setPreset] = useState("30d");
  const [data, setData] = useState<TeamStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!workspaceSlug) return;
    setLoading(true);
    const { dateFrom, dateTo } = getDateRange(preset);
    getTeamStats(workspaceSlug, teamId, dateFrom, dateTo)
      .then((d) => { setData(d); setFailed(false); })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [workspaceSlug, teamId, preset]);

  if (failed) return <EmptyState icon="teams" title={t("teams.notFound")} description={t("teams.statsUnavailable")} />;

  const o = data?.overview;
  const range = getDateRange(preset);
  return (
    <div className="w-full max-w-[80rem] mx-auto">
      <div className="flex items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3 min-w-0">
          {data && <TeamIcon size="md" />}
          <div className="min-w-0">
            <h2 className="text-lg font-body-bold text-heading truncate">{data?.team.name ?? t("teams.statsTitle")}</h2>
            <p className="text-xs text-muted">{t("teams.statsTitle")}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {data && workspaceSlug && (
            <Link to={workspacePath(workspaceSlug, `teams/${data.team.id}`)} className="text-sm text-primary hover:underline whitespace-nowrap">
              {t(can(P.TEAM_MANAGE) ? "teams.editTeam" : "teams.viewTeam")}
            </Link>
          )}
          <DateRangeSelector selected={preset} onChange={setPreset} />
        </div>
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : data && o && workspaceSlug ? (
        <div className={clsx("space-y-4 transition-opacity", loading && "opacity-50")} aria-busy={loading}>
          <StatTiles tiles={[
            { label: t("teams.statsResolved"), value: o.resolvedTotal, desc: t("teams.statsResolvedDesc"), sub: `${o.resolvedPeriod} ${t("stats.thisPeriod")}` },
            { label: t("stats.totalAssigned"), value: o.totalAssigned, desc: t("teams.statsAssignedDesc") },
            { label: t("stats.activeTickets"), value: o.activeTickets, desc: t("teams.statsActiveDesc") },
            { label: t("reports.avgResolution"), value: formatHours(o.avgResolutionTimeHours), desc: t("teams.statsResolutionDesc") },
            { label: t("reports.avgFirstResponse"), value: formatHours(o.avgFirstResponseTimeHours), desc: t("teams.statsFirstResponseDesc") },
            { label: t("reports.csatScore"), value: formatCsat(o.csatScore), desc: t("teams.statsCsatDesc"), sub: o.csatResponseCount > 0 ? `${o.csatResponseCount} ${t("reports.csatResponses")}` : undefined },
          ]} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <TicketsByStatusChart data={data.ticketsByStatus} title={t("teams.statsByStatus")} />
            <TrendCard title={t("stats.resolutionTrend")} seriesName={t("reports.resolved")} data={data.resolutionTrend} from={range.dateFrom ? new Date(range.dateFrom) : null} to={new Date()} />
          </div>
          <StatsTicketsTable workspaceSlug={workspaceSlug} filter={{ teamIds: [data.team.id] }} title={t("teams.statsTickets")} />
        </div>
      ) : (
        <p className="text-sm text-muted text-center py-12">{t("reports.noData")}</p>
      )}
    </div>
  );
}
