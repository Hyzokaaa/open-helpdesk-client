import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from "date-fns";

/** Tickets on one day (or in the week that starts on it): `date` is `yyyy-MM-dd`. */
export type SeriesPoint<K extends string> = { date: string } & Record<K, number>;

const DAY = "yyyy-MM-dd";
/** Past this many days a chart counts by week: a point per day stops being readable. */
export const WEEKLY_PAST_DAYS = 62;

/**
 * One point for every day from `from` to `to`, with zero where the server sent none: it only
 * sends the days that had tickets, and a chart that skips the rest draws a line between two days
 * a week apart as if nothing had happened in between.
 */
export function fillDays<K extends string>(points: SeriesPoint<K>[], keys: K[], from: Date, to: Date): SeriesPoint<K>[] {
  const byDate = new Map(points.map((p) => [p.date.slice(0, 10), p]));
  const days = Math.max(0, differenceInCalendarDays(to, from));
  return Array.from({ length: days + 1 }, (_, i) => {
    const date = format(addDays(from, i), DAY);
    const found = byDate.get(date);
    const point = { date } as SeriesPoint<K>;
    for (const key of keys) (point as Record<K, number>)[key] = found?.[key] ?? 0;
    return point;
  });
}

/** The same counts added up by week, each under the Monday it starts on. */
export function byWeek<K extends string>(points: SeriesPoint<K>[], keys: K[]): SeriesPoint<K>[] {
  const weeks = new Map<string, SeriesPoint<K>>();
  for (const p of points) {
    const date = format(startOfWeek(parseISO(p.date), { weekStartsOn: 1 }), DAY);
    const week = weeks.get(date) ?? ({ date, ...Object.fromEntries(keys.map((k) => [k, 0])) } as SeriesPoint<K>);
    for (const key of keys) (week as Record<K, number>)[key] += p[key];
    weeks.set(date, week);
  }
  return [...weeks.values()];
}

/**
 * What a chart over time draws for a period: every day of it, or every week when it is long.
 * With no `from` (the "all" period) it starts on the first day that has tickets. A day the server
 * sent from just outside the period is drawn too: it counts days in its own time zone, so a ticket
 * of late tonight can come dated tomorrow, and leaving it out would make the chart add up to less
 * than the figures beside it.
 */
export function chartSeries<K extends string>(points: SeriesPoint<K>[], keys: K[], from: Date | null, to: Date): { unit: "day" | "week"; points: SeriesPoint<K>[] } {
  if (points.length === 0 && !from) return { unit: "day", points: [] };
  const dates = points.map((p) => p.date.slice(0, 10)).sort();
  const earliest = dates.length ? parseISO(dates[0]) : null;
  const latest = dates.length ? parseISO(dates[dates.length - 1]) : null;
  const first = !from || (earliest && earliest < from) ? earliest ?? to : from;
  const last = latest && differenceInCalendarDays(latest, to) > 0 ? latest : to;
  const days = fillDays(points, keys, first, last);
  return days.length > WEEKLY_PAST_DAYS ? { unit: "week", points: byWeek(days, keys) } : { unit: "day", points: days };
}

/** A long run of counts added up into at most `size` points, for a drawing too small to show them all. */
export function inBuckets(values: number[], size = 12): number[] {
  if (values.length <= size) return values;
  const per = Math.ceil(values.length / size);
  const out: number[] = [];
  for (let i = 0; i < values.length; i += per) out.push(values.slice(i, i + per).reduce((sum, v) => sum + v, 0));
  return out;
}
