import useTranslation from "@modules/app/i18n/useTranslation";
import ChartCard from "./ChartCard";
import RankedBars from "./RankedBars";

interface Props {
  data: { organizationId: string; name: string; count: number }[];
}

export default function TicketsByOrganizationChart({ data }: Props) {
  const { t } = useTranslation();
  if (data.length === 0) return null;
  const rows = [...data].sort((a, b) => b.count - a.count).map((d) => ({ key: d.organizationId, name: d.name, values: [d.count] }));

  return (
    <ChartCard title={t("reports.byOrganization")}>
      <RankedBars rows={rows} heading={t("reports.colOrganization")} series={[{ name: t("reports.tickets"), color: "in" }]} share />
    </ChartCard>
  );
}
