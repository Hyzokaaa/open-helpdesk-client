import { subDays, startOfDay, endOfDay } from "date-fns";

/**
 * Report range for a preset, as ISO instants: local start of the first day to local
 * end of today, converted to UTC so the backend sees the same moments the user means.
 */
/** Days a preset goes back; null for the "all" period, which has no start. */
export function presetDays(preset: string): number | null {
  if (preset === "all") return null;
  return preset === "7d" ? 7 : preset === "90d" ? 90 : 30;
}

export function getDateRange(preset: string, now: Date = new Date()) {
  const days = presetDays(preset);
  if (days === null) return { dateFrom: "", dateTo: "" };
  return {
    dateFrom: startOfDay(subDays(now, days)).toISOString(),
    dateTo: endOfDay(now).toISOString(),
  };
}

/**
 * The period just before a preset's, as long as it: what its figures are compared with. Null for
 * "all", which has nothing before it.
 */
export function getPreviousDateRange(preset: string, now: Date = new Date()) {
  const days = presetDays(preset);
  if (days === null) return null;
  return {
    dateFrom: startOfDay(subDays(now, days * 2 + 1)).toISOString(),
    dateTo: endOfDay(subDays(now, days + 1)).toISOString(),
  };
}
