interface Props {
  values: number[];
  /** The colour of what it counts: see the chart colours of the theme. */
  color: "in" | "done";
  className?: string;
}

const W = 72;
const H = 28;
const PAD = 3;

/** The shape of a figure over the period, beside the figure itself: no axis and no numbers. */
export default function Sparkline({ values, color, className }: Props) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const x = (i: number) => PAD + (i * (W - PAD * 2)) / (values.length - 1);
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const stroke = color === "in" ? "var(--color-chart-in)" : "var(--color-chart-done)";
  const last = values.length - 1;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" className={className}>
      <polyline points={values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(values[last])} r={3} fill={stroke} stroke="var(--color-surface)" strokeWidth={1.5} />
    </svg>
  );
}
