import { formatCalendarDate, type DateFormatOption } from "@modules/app/utils/format-date";

/** The user's time zone, or the browser's for "auto". */
function zoneOf(timezone?: string): string | undefined {
  return timezone && timezone !== "auto" ? timezone : undefined;
}

/** The calendar day of a moment in a time zone, as YYYY-MM-DD. */
export function dayKeyOf(date: string | Date, timezone?: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zoneOf(timezone), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(date));
}

/** The time of a moment in a time zone, as HH:mm. */
export function timeOf(date: string | Date, timezone?: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: zoneOf(timezone), hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(date));
}

export interface DayGroup<T> {
  day: string;
  items: T[];
}

/** Items already newest first, gathered under their calendar day in the user's time zone, in the same order. */
export function groupByDay<T>(items: T[], dateOf: (item: T) => string | null | undefined, timezone?: string): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const date = dateOf(item);
    const day = date ? dayKeyOf(date, timezone) : "";
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

/** A day's heading: today and yesterday by name, any other day as a date in the user's order. */
export function dayHeading(
  day: string,
  options: { now: Date; timezone?: string; format: DateFormatOption; t: (key: string) => string },
): string {
  if (!day) return "";
  const today = dayKeyOf(options.now, options.timezone);
  // Noon, so no time zone pushes the day before into another one
  const yesterday = dayKeyOf(new Date(new Date(`${today}T12:00:00Z`).getTime() - 86_400_000), "UTC");
  if (day === today) return options.t("notifications.today");
  if (day === yesterday) return options.t("notifications.yesterday");
  return formatCalendarDate(day, options.format);
}
