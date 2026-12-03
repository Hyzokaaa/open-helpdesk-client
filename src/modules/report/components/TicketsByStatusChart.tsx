import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from "recharts";
import useTranslation from "@modules/app/i18n/useTranslation";
import { nameIn } from "@modules/app/i18n/localized-name";
import { statusColorHex } from "@modules/ticket-status/domain/ticket-statuses";
import type { TicketsByStatusRow } from "../services/report.service";

interface Props {
  data: TicketsByStatusRow[];
  title?: string;
}

/** A slice per workspace status, with its colour and its name in the reader's language. */
export default function TicketsByStatusChart({ data, title }: Props) {
  const { t, lang } = useTranslation();
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const heading = title ?? t("reports.byStatus");

  if (data.length === 0) {
    return (
      <div className="bg-surface border border-border-card rounded-xl p-4 shadow-sm">
        <p className="text-sm font-semibold text-heading mb-3">{heading}</p>
        <p className="text-sm text-muted text-center py-10">{t("reports.noData")}</p>
      </div>
    );
  }

  const chartData = data.map((d) => ({ name: nameIn(d, lang), value: d.count, id: d.statusId, color: statusColorHex(d.color) }));

  return (
    <div className="bg-surface border border-border-card rounded-xl p-4 shadow-sm">
      <p className="text-sm font-semibold text-heading mb-3">{heading}</p>
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={80} label={false}>
            {chartData.map((entry) => (
              <Cell key={entry.id} fill={entry.color} />
            ))}
          </Pie>
          <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" className="fill-heading text-2xl font-bold">{total}</text>
          <Tooltip />
          <Legend iconType="circle" iconSize={8} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
