import useTranslation from "@modules/app/i18n/useTranslation";
import { ReportOverview } from "../services/report.service";
import { changeOf, pointsChange } from "../domain/change";
import { formatCsat, formatHours } from "../domain/stat-format";
import StatTiles, { type StatTile } from "./StatTiles";

interface Props {
  overview: ReportOverview;
  /** Tickets created in the period: the overview only counts the resolved ones. */
  created?: number;
  /** The same figures for the period before, to say how each one moved. */
  previous?: { overview: ReportOverview; created: number } | null;
  /** Created and resolved, point by point, drawn small beside their figures. */
  trend?: { created: number[]; resolved: number[] };
  /** Days of the period, to say what the changes compare with. */
  days?: number | null;
}

/** The figures a workspace's report opens with, each with how it moved against the period before. */
export default function OverviewCards({ overview, created, previous, trend, days }: Props) {
  const { t } = useTranslation();
  const before = previous?.overview;

  const tiles: StatTile[] = [{ label: t("reports.openTickets"), value: overview.openTickets }];
  // More tickets coming in is neither good nor bad news by itself
  if (created !== undefined) tiles.push({ label: t("reports.created"), value: created, change: changeOf(created, previous?.created), upIsGood: null, trend: trend && { values: trend.created, color: "in" } });
  tiles.push(
    { label: t("reports.resolvedPeriod"), value: overview.resolvedThisPeriod, change: changeOf(overview.resolvedThisPeriod, before?.resolvedThisPeriod), trend: trend && { values: trend.resolved, color: "done" } },
    { label: t("reports.avgFirstResponse"), value: formatHours(overview.avgFirstResponseTimeHours), change: changeOf(overview.avgFirstResponseTimeHours, before?.avgFirstResponseTimeHours), upIsGood: false },
    { label: t("reports.avgResolution"), value: formatHours(overview.avgResolutionTimeHours), change: changeOf(overview.avgResolutionTimeHours, before?.avgResolutionTimeHours), upIsGood: false },
    { label: t("reports.csatScore"), value: formatCsat(overview.csatScore), change: pointsChange(overview.csatScore, before?.csatScore), sub: overview.csatResponseCount > 0 ? `${overview.csatResponseCount} ${t("reports.csatResponses")}` : undefined },
  );
  if (overview.slaFirstResponseMet !== null) tiles.push({ label: t("reports.slaFirstResponse"), value: `${overview.slaFirstResponseMet}%`, change: pointsChange(overview.slaFirstResponseMet, before?.slaFirstResponseMet) });
  if (overview.slaResolutionMet !== null) tiles.push({ label: t("reports.slaResolution"), value: `${overview.slaResolutionMet}%`, change: pointsChange(overview.slaResolutionMet, before?.slaResolutionMet) });

  return <StatTiles tiles={tiles} note={previous && days ? t("reports.vsPrevious").replace("{n}", String(days)) : undefined} />;
}
