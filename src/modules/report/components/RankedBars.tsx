import { useEffect, useState } from "react";
import { Link } from "react-router";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";

export interface BarRow {
  key: string;
  name: string;
  /** Something richer than the name to show in its place (an avatar beside it). */
  label?: React.ReactNode;
  /** One figure per series, in their order. */
  values: number[];
  /** Where the row goes: the statistics of that agent or team. */
  to?: string;
}

interface Props {
  rows: BarRow[];
  /** What the rows are ("Category", "Agent"): the heading of the first column. */
  heading: string;
  /** What each figure of a row counts: the headings of the other columns. The bar draws the first. */
  series: { name: string; color: "in" | "done" }[];
  /** Adds what part of the total each row is, for rows that add up to a whole. */
  share?: boolean;
  /** Rows shown before the rest folds under "and N more". */
  limit?: number;
}

const BAR = { in: "bg-chart-in/15", done: "bg-chart-done/15" };

/**
 * Things compared by a count, as a list: the name over a bar as long as its count, and the figures
 * in columns at the right, where the eye runs down them. One component for every "tickets by
 * something" of the reports, so they all read the same. It is a table, so its headings and figures
 * are read out as they are seen and nothing has to be repeated for screen readers.
 */
export default function RankedBars({ rows, heading, series, share, limit = 8 }: Props) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  // Bars grow from the left once, when the list first shows
  const [grown, setGrown] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setGrown(true)); return () => cancelAnimationFrame(id); }, []);

  const max = Math.max(1, ...rows.map((r) => r.values[0]));
  const total = rows.reduce((sum, r) => sum + r.values[0], 0);
  const part = (value: number) => { const pct = total === 0 ? 0 : (value / total) * 100; return `${pct > 0 && pct < 1 ? "<1" : Math.round(pct)}%`; };
  const shown = all ? rows : rows.slice(0, limit);

  return (
    <div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="pb-2 pl-2 text-left font-normal font-body-medium">{heading}</th>
            {series.map((s) => <th key={s.name} scope="col" className="pb-2 pl-4 text-right font-normal font-body-medium whitespace-nowrap">{s.name}</th>)}
            {share && <th scope="col" className="pb-2 pl-3 text-right font-normal font-body-medium">%</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.key}>
              {/* `max-w-0` with the full width lets a long name be cut instead of pushing the figures out */}
              <th scope="row" className="w-full max-w-0 py-0.5 text-left font-normal">
                <div className="relative flex h-8 items-center rounded-md px-2">
                  <span
                    aria-hidden="true"
                    className={clsx("absolute inset-y-0 left-0 rounded-md transition-[width] duration-500 ease-out motion-reduce:transition-none", BAR[series[0].color])}
                    style={{ width: grown ? `${Math.max(row.values[0] > 0 ? 1.5 : 0, (row.values[0] / max) * 100)}%` : 0 }}
                  />
                  {row.to
                    ? <Link to={row.to} title={row.name} className="relative min-w-0 truncate text-body hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary-600">{row.label ?? row.name}</Link>
                    : <span title={row.name} className="relative min-w-0 truncate text-body">{row.label ?? row.name}</span>}
                </div>
              </th>
              {row.values.map((value, i) => <td key={series[i].name} className="pl-4 text-right tabular-nums font-body-semibold text-heading">{value}</td>)}
              {share && <td className="pl-3 text-right tabular-nums text-muted">{part(row.values[0])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 ml-2 text-xs text-primary hover:underline cursor-pointer">
          {all ? t("reports.showFewer") : t("reports.moreRows").replace("{n}", String(rows.length - limit))}
        </button>
      )}
    </div>
  );
}
