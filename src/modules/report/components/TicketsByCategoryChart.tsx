import { nameIn } from "@modules/app/i18n/localized-name";
import useTranslation from "@modules/app/i18n/useTranslation";
import ChartCard, { NoChartData } from "./ChartCard";
import RankedBars from "./RankedBars";

interface Props {
  data: { category: string; translations?: Record<string, string>; count: number }[];
}

export default function TicketsByCategoryChart({ data }: Props) {
  const { t, lang } = useTranslation();
  const rows = [...data].sort((a, b) => b.count - a.count).map((d) => ({ key: d.category, name: nameIn({ name: d.category, translations: d.translations }, lang), values: [d.count] }));

  return (
    <ChartCard title={t("reports.byCategory")}>
      {rows.length === 0 ? <NoChartData text={t("reports.noData")} /> : <RankedBars rows={rows} heading={t("reports.colCategory")} series={[{ name: t("reports.tickets"), color: "in" }]} share />}
    </ChartCard>
  );
}
