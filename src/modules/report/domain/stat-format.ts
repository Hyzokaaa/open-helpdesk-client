/** A duration in hours as a statistics card shows it: minutes, hours or days; "<1m" under a minute, "N/A" for none. */
export function formatHours(hours: number | null): string {
  if (hours === null) return "N/A";
  // Under a minute it rounds to "0m", which reads as "never took any time"
  if (hours * 60 < 1) return "<1m";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

/** A satisfaction score (0-100) as a percentage; "N/A" for none. */
export function formatCsat(score: number | null): string {
  if (score === null) return "N/A";
  return `${Math.round(score)}%`;
}
