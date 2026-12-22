import clsx from "clsx";

interface Props {
  title: string;
  /** What is counted, when the title does not say it. */
  hint?: string;
  /** Controls of this card, at the right of its title. */
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** The frame every chart of a report sits in: its title, what it counts, and the chart. */
export default function ChartCard({ title, hint, action, children, className }: Props) {
  return (
    <section className={clsx("bg-surface border border-border-card rounded-xl p-5 shadow-sm h-full", className)}>
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-heading">{title}</h3>
          {hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** What a chart shows when the period has nothing for it. */
export function NoChartData({ text }: { text: string }) {
  return <p className="text-sm text-muted text-center py-10">{text}</p>;
}
