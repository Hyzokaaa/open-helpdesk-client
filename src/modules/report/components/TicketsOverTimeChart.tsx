import useTranslation from "@modules/app/i18n/useTranslation";
import { chartSeries } from "../domain/time-series";
import TimeSeriesChart from "./TimeSeriesChart";

interface Props {
  data: { date: string; created: number; resolved: number }[];
  /** The period the report is for; no start for all time. */
  from: Date | null;
  to: Date;
}

/** Tickets created and resolved over the period, and whether the queue grew or shrank in it. */
export default function TicketsOverTimeChart({ data, from, to }: Props) {
  const { t } = useTranslation();
  const { unit, points } = chartSeries(data, ["created", "resolved"], from, to);
  const net = points.reduce((sum, p) => sum + p.created - p.resolved, 0);
  const summary = points.length === 0 ? undefined
    : net === 0 ? t("reports.queueEven")
    : t(net > 0 ? "reports.queueGrew" : "reports.queueShrank").replace("{n}", String(Math.abs(net)));

  return (
    <TimeSeriesChart
      title={t("reports.overTime")}
      summary={summary && `${t(unit === "week" ? "reports.perWeek" : "reports.perDay")}. ${summary}`}
      points={points}
      unit={unit}
      series={[{ key: "created", name: t("reports.created"), color: "in" }, { key: "resolved", name: t("reports.resolved"), color: "done" }]}
    />
  );
}
