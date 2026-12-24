import TicketsByTeamChart from "../components/TicketsByTeamChart";
import { useEffect, useState } from "react";
import clsx from "clsx";

import { getDateRange, getPreviousDateRange, presetDays } from "../domain/get-date-range";
import { chartSeries, inBuckets } from "../domain/time-series";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useTranslation from "@modules/app/i18n/useTranslation";
import LoadError from "@modules/app/modules/ui/components/LoadError/LoadError";
import { ReportData, getReport } from "../services/report.service";
import DateRangeSelector from "../components/DateRangeSelector";
import OverviewCards from "../components/OverviewCards";
import TicketsOverTimeChart from "../components/TicketsOverTimeChart";
import TicketsByStatusChart from "../components/TicketsByStatusChart";
import TicketsByPriorityChart from "../components/TicketsByPriorityChart";
import TicketsByCategoryChart from "../components/TicketsByCategoryChart";
import TopAgentsChart from "../components/TopAgentsChart";
import CsatChart from "../components/CsatChart";
import TicketsByOrganizationChart from "../components/TicketsByOrganizationChart";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import { isPermissionDenied } from "@modules/app/modules/http/domain/permission-denied";
import NoPermission from "@modules/app/modules/ui/components/NoPermission/NoPermission";

const sum = <K extends string>(rows: Record<K, number>[], key: K) => rows.reduce((total, row) => total + row[key], 0);

export default function WorkspaceReportsPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { t } = useTranslation();
  const [preset, setPreset] = useState("30d");
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  // The server refused the reports to this person (403): no use trying again
  const [denied, setDenied] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // Bumped by "Try again" to ask for the same period once more
  const [attempt, setAttempt] = useState(0);
  // The period before, to say how each figure moved; none for "all"
  const [previous, setPrevious] = useState<ReportData | null>(null);

  useEffect(() => {
    if (!workspaceSlug) return;
    setLoading(true);
    const { dateFrom, dateTo } = getDateRange(preset);

    getReport(workspaceSlug, dateFrom, dateTo)
      .then((d) => { setData(d); setDenied(false); setLoadFailed(false); })
      // The figures of another period would be wrong under this one: none, and the error instead
      .catch((err) => {
        setData(null);
        if (isPermissionDenied(err)) setDenied(true);
        else setLoadFailed(true);
      })
      .finally(() => setLoading(false));

    const before = getPreviousDateRange(preset);
    setPrevious(null);
    if (before) getReport(workspaceSlug, before.dateFrom, before.dateTo, { silent: true }).then(setPrevious).catch(() => {});
  }, [workspaceSlug, preset, attempt]);

  // The period as dates, for the charts over time; what the figures at the top draw small
  const range = getDateRange(preset);
  const from = range.dateFrom ? new Date(range.dateFrom) : null;
  const to = new Date();
  const points = data ? chartSeries(data.ticketsOverTime, ["created", "resolved"], from, to).points : [];
  const trend = points.length > 1 ? { created: inBuckets(points.map((p) => p.created)), resolved: inBuckets(points.map((p) => p.resolved)) } : undefined;

  return (
    <div className="w-full max-w-[80rem] mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-body-bold text-heading">{t("reports.title")}</h2>
        {/* No period to pick from when the reports are not for this person */}
        {!denied && <DateRangeSelector selected={preset} onChange={setPreset} />}
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-12">
          <Spinner width={24} />
        </div>
      ) : denied ? (
        <NoPermission message={t("reports.noPermission")} />
      ) : loadFailed ? (
        <LoadError message={t("reports.loadError")} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !data ? (
        <p className="text-sm text-muted text-center py-12">{t("reports.noData")}</p>
      ) : (
        // While another period loads, the page keeps what it showed instead of jumping to a spinner
        <div className={clsx("space-y-4 transition-opacity", loading && "opacity-50")} aria-busy={loading}>
          <OverviewCards
            overview={data.overview}
            created={sum(data.ticketsOverTime, "created")}
            previous={previous ? { overview: previous.overview, created: sum(previous.ticketsOverTime, "created") } : null}
            trend={trend}
            days={presetDays(preset)}
          />

          <TicketsOverTimeChart data={data.ticketsOverTime} from={from} to={to} />
          {/* Each row pairs charts of the same kind, and its two cards are as tall as each other */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <TicketsByStatusChart data={data.ticketsByStatus} />
            <CsatChart
              data={data.csatBreakdown}
              score={data.overview.csatScore}
              total={data.overview.csatResponseCount}
            />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <TicketsByCategoryChart data={data.ticketsByCategory} />
            <TicketsByPriorityChart data={data.ticketsByPriority} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {data.ticketsByOrganization && <TicketsByOrganizationChart data={data.ticketsByOrganization} />}
            <div className="flex flex-col gap-4">
              <div className="flex-1"><TopAgentsChart data={data.topAgents} /></div>
              {data.ticketsByTeam && data.ticketsByTeam.length > 0 && <div className="flex-1"><TicketsByTeamChart data={data.ticketsByTeam} /></div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
