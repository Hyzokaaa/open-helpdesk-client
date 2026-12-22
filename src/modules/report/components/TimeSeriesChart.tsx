import { useState } from "react";
import clsx from "clsx";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { addDays, parseISO } from "date-fns";
import useTranslation from "@modules/app/i18n/useTranslation";
import ChartCard, { NoChartData } from "./ChartCard";

export interface TimeSeries {
  key: string;
  name: string;
  color: "in" | "done";
}

interface Props {
  title: string;
  /** One point per day, or per week: `date` is its day, or the Monday the week starts on. */
  points: ({ date: string } & Record<string, number | string>)[];
  unit: "day" | "week";
  series: TimeSeries[];
  /** A sentence under the title with what the period amounts to. */
  summary?: string;
}

const COLOR = { in: "var(--color-chart-in)", done: "var(--color-chart-done)" };
const AXIS = { fontSize: 11, fill: "var(--color-subtle)" };

function Key({ color, shape }: { color: "in" | "done"; shape: "line" | "box" }) {
  return <span aria-hidden="true" className={clsx("inline-block shrink-0 rounded-full", shape === "line" ? "h-0.5 w-3.5" : "size-2")} style={{ background: COLOR[color] }} />;
}

/**
 * Tickets over a period: a thin column per thing counted (created, resolved) for every day or week
 * of it. Columns and not a line, because these are counts of separate days: a line draws a slope
 * between two of them that did not happen. Pointing at a date gives every count of that date; the
 * same figures can be read as a table.
 */
export default function TimeSeriesChart({ title, points, unit, series, summary }: Props) {
  const { t, lang } = useTranslation();
  const [view, setView] = useState<"chart" | "table">("chart");
  const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const short = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" });
  const long = new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "long" });
  const when = (date: string, format: Intl.DateTimeFormat) => {
    const day = parseISO(date);
    return unit === "week" ? `${short.format(day)} – ${short.format(addDays(day, 6))}` : format.format(day);
  };
  const total = (key: string) => points.reduce((sum, p) => sum + Number(p[key] ?? 0), 0);

  const toggle = points.length > 0 && (
    <div className="flex shrink-0 rounded-lg border border-border-card p-0.5 text-xs" role="group" aria-label={title}>
      {(["chart", "table"] as const).map((v) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
          className={clsx("px-2.5 py-1 rounded-md cursor-pointer transition-colors", view === v ? "bg-surface-hover text-heading font-body-semibold" : "text-muted hover:text-heading")}>
          {t(v === "chart" ? "reports.viewChart" : "reports.viewTable")}
        </button>
      ))}
    </div>
  );

  return (
    <ChartCard title={title} hint={summary ?? t(unit === "week" ? "reports.perWeek" : "reports.perDay")} action={toggle}>
      {points.length === 0 ? <NoChartData text={t("reports.noData")} /> : view === "table" ? (
        <div className="max-h-72 overflow-auto rounded-lg border border-border-card">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-normal font-body-medium">{t("reports.date")}</th>
                {series.map((s) => <th key={s.key} scope="col" className="px-3 py-2 text-right font-normal font-body-medium">{s.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.date} className="border-t border-border-row">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal text-body">{when(p.date, long)}</th>
                  {series.map((s) => <td key={s.key} className="px-3 py-1.5 text-right tabular-nums text-heading">{p[s.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {series.length > 1 && (
            <ul className="flex flex-wrap gap-x-6 gap-y-1 mb-3 text-xs text-muted">
              {series.map((s) => (
                <li key={s.key} className="flex items-center gap-2">
                  <Key color={s.color} shape="box" />{s.name}
                  <span className="font-body-semibold text-heading tabular-nums">{total(s.key)}</span>
                </li>
              ))}
            </ul>
          )}
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barGap={2} barCategoryGap="20%">
              <CartesianGrid vertical={false} stroke="var(--color-chart-grid)" />
              <XAxis dataKey="date" tick={AXIS} tickFormatter={(d: string) => short.format(parseISO(d))} axisLine={{ stroke: "var(--color-border-hover)" }} tickLine={false} tickMargin={8} minTickGap={36} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tick={AXIS} tickCount={4} width={30} axisLine={false} tickLine={false} />
              <Tooltip
                cursor={{ fill: "var(--color-surface-hover)" }}
                isAnimationActive={false}
                content={({ active, payload, label }) => !active || !payload?.length ? null : (
                  <div className="rounded-lg border border-border-card bg-surface px-3 py-2 shadow-lg">
                    <p className="text-xs text-muted mb-1.5">{when(String(label), long)}</p>
                    {series.map((s) => (
                      <p key={s.key} className="flex items-center gap-2 text-sm">
                        <Key color={s.color} shape="box" />
                        <span className="font-body-bold text-heading tabular-nums">{String(payload[0].payload[s.key])}</span>
                        <span className="text-muted">{s.name}</span>
                      </p>
                    ))}
                  </div>
                )}
              />
              {series.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.name} fill={COLOR[s.color]} maxBarSize={series.length > 1 ? 10 : 14} radius={[3, 3, 0, 0]} isAnimationActive={!still} animationDuration={500} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </>
      )}
    </ChartCard>
  );
}
