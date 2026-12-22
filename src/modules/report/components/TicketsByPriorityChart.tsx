import useTranslation from "@modules/app/i18n/useTranslation";
import ChartCard, { NoChartData } from "./ChartCard";
import RankedBars from "./RankedBars";

/** Priorities have an order, and the chart keeps it: the most urgent first. */
const ORDER = ["critical", "high", "medium", "low"];

interface Props {
  data: { priority: string; count: number }[];
}

export default function TicketsByPriorityChart({ data }: Props) {
  const { t, tEnum } = useTranslation();
  const place = (p: string) => { const i = ORDER.indexOf(p); return i === -1 ? ORDER.length : i; };
  const rows = [...data].sort((a, b) => place(a.priority) - place(b.priority)).map((d) => ({ key: d.priority, name: tEnum("priority", d.priority), values: [d.count] }));

  return (
    <ChartCard title={t("reports.byPriority")}>
      {rows.length === 0 ? <NoChartData text={t("reports.noData")} /> : <RankedBars rows={rows} heading={t("reports.colPriority")} series={[{ name: t("reports.tickets"), color: "in" }]} share />}
    </ChartCard>
  );
}
