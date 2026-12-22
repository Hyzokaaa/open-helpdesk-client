import useTranslation from "@modules/app/i18n/useTranslation";
import Breakdown from "./Breakdown";
import ChartCard from "./ChartCard";

/** The answers in their own order, best first, each with the colour of what it means. */
const RATINGS: [string, string][] = [
  ["good", "var(--color-chart-done)"],
  ["neutral", "var(--color-chart-neutral)"],
  ["bad", "var(--color-danger)"],
];

interface Props {
  data: { rating: string; count: number }[];
  score: number | null;
  total: number;
}

export default function CsatChart({ data, score, total }: Props) {
  const { t, tEnum } = useTranslation();

  if (data.length === 0) return null;

  const count = (rating: string) => data.find((d) => d.rating === rating)?.count ?? 0;
  return (
    <ChartCard
      title={t("reports.csat")}
      hint={`${total} ${t("reports.csatResponses")}`}
      action={<p className="text-2xl leading-none font-body-bold text-heading">{score !== null ? `${Math.round(score)}%` : "N/A"}</p>}
    >
      <Breakdown parts={RATINGS.map(([rating, color]) => ({ key: rating, name: tEnum("csat", rating), count: count(rating), color }))} />
    </ChartCard>
  );
}
