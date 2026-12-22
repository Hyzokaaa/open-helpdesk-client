import { chartSeries } from "../domain/time-series";
import TimeSeriesChart from "./TimeSeriesChart";

interface Props {
  title: string;
  seriesName: string;
  data: { date: string; resolved: number }[];
  /** What the points count: tickets resolved, or tickets that came in. */
  color?: "in" | "done";
  /** The period the statistics are for; no start for all time. */
  from: Date | null;
  to: Date;
}

/** Tickets per day (resolved, or created), as a statistics page shows them. */
export default function TrendCard({ title, seriesName, data, color = "done", from, to }: Props) {
  const { unit, points } = chartSeries(data, ["resolved"], from, to);
  return <TimeSeriesChart title={title} points={points} unit={unit} series={[{ key: "resolved", name: seriesName, color }]} />;
}
