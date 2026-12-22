/** How a figure moved against the period before: which way, and by how much of what it was. */
export interface Change {
  direction: "up" | "down" | "same";
  /** Share of the earlier figure, 0.25 for a quarter more or less; null when it was zero, so there is no share to give. */
  ratio: number | null;
  /** For a figure that is itself a percentage: how many points it moved, which is what is shown. */
  points?: number;
}

/** The change from `previous` to `current`; null when either is unknown, so nothing is shown. */
export function changeOf(current: number | null | undefined, previous: number | null | undefined): Change | null {
  if (current === null || current === undefined || previous === null || previous === undefined) return null;
  if (current === previous) return { direction: "same", ratio: 0 };
  const direction = current > previous ? "up" : "down";
  return { direction, ratio: previous === 0 ? null : Math.abs(current - previous) / Math.abs(previous) };
}

/** Whether the change is good news: more resolved is, more hours to answer is not. Null when nothing moved. */
export function isGoodNews(change: Change, upIsGood: boolean): boolean | null {
  if (change.direction === "same") return null;
  return (change.direction === "up") === upIsGood;
}

/** The share as a percentage, without decimals past ten: "8.3%", "25%", "140%". */
export function changeText(change: Change): string {
  if (change.ratio === null) return "";
  const pct = change.ratio * 100;
  return `${pct < 10 ? pct.toFixed(1).replace(/\.0$/, "") : Math.round(pct)}%`;
}

/**
 * The change between two percentages, in points: satisfaction going from 77% to 91% moved 14
 * points. As a share it would read "18%", which nobody takes for what it is.
 */
export function pointsChange(current: number | null | undefined, previous: number | null | undefined): Change | null {
  const change = changeOf(current, previous);
  if (!change) return null;
  const moved = Math.abs((current as number) - (previous as number));
  // One decimal only where it matters: "0.5 pts", but "14 pts"
  return { ...change, points: moved >= 10 ? Math.round(moved) : Math.round(moved * 10) / 10 };
}
