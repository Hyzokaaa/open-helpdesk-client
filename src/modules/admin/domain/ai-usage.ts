/** The month a date falls in, `YYYY-MM`, in UTC like the server counts it. */
export function usageMonth(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** This month and the ones before it, newest first. */
export function recentMonths(now: Date, count = 12): string[] {
  return Array.from({ length: count }, (_, i) => usageMonth(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
}

/** A month from the address when it looks like one; this month otherwise. */
export function parseMonthParam(value: string | null, now: Date): string {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : usageMonth(now);
}

/** "December 2026" in the reader's language. */
export function monthLabel(month: string, locale: string): string {
  const [year, index] = month.split("-").map(Number);
  const text = new Date(Date.UTC(year, index - 1, 1)).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * A cost in USD as shown: cents from a cent up; below that, two significant digits, because AI
 * calls cost fractions of a cent and "$0.00" would hide them.
 */
export function formatUsdCost(cost: string): string {
  const value = Number(cost);
  if (!Number.isFinite(value) || value === 0) return "$0.00";
  if (value >= 0.01) return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const decimals = Math.min(12, 1 - Math.floor(Math.log10(value)));
  return `$${value.toFixed(decimals)}`;
}
