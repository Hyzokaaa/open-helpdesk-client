import useTranslation from "@modules/app/i18n/useTranslation";
import { nameIn } from "@modules/app/i18n/localized-name";
import { statusColorHex } from "@modules/ticket-status/domain/ticket-statuses";
import type { TicketsByStatusRow } from "../services/report.service";
import Breakdown from "./Breakdown";
import ChartCard, { NoChartData } from "./ChartCard";

interface Props {
  data: TicketsByStatusRow[];
  title?: string;
}

/** The tickets split by workspace status, each with its colour and its name in the reader's language. */
export default function TicketsByStatusChart({ data, title }: Props) {
  const { t, lang } = useTranslation();
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <ChartCard title={title ?? t("reports.byStatus")} action={data.length > 0 && <p className="text-2xl leading-none font-body-bold text-heading">{total}</p>}>
      {data.length === 0
        ? <NoChartData text={t("reports.noData")} />
        : <Breakdown parts={data.map((d) => ({ key: d.statusId, name: nameIn(d, lang), count: d.count, color: statusColorHex(d.color) }))} />}
    </ChartCard>
  );
}
