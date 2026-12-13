import clsx from "clsx";

interface Step {
  key: string;
  /** Shown under its number; left out, only the number. */
  label?: string;
}

interface Props {
  steps: Step[];
  /** The index of the step being done. */
  current: number;
  /** What the steps are, for screen readers. */
  ariaLabel: string;
  className?: string;
}

/**
 * Where a wizard is: one numbered circle per step, the ones done ticked and joined by a filled line,
 * so the person knows how many steps there are and how many are left.
 */
export default function Stepper({ steps, current, ariaLabel, className }: Props) {
  return (
    <ol aria-label={ariaLabel} className={clsx("flex items-start w-full", className)}>
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li
            key={step.key}
            aria-current={active ? "step" : undefined}
            className={clsx("flex items-start", i < steps.length - 1 && "flex-1")}
          >
            <div className="flex flex-col items-center gap-1 shrink-0 min-w-[2rem]">
              <span
                className={clsx(
                  "w-8 h-8 rounded-full flex items-center justify-center text-sm font-body-semibold border-2 transition-colors",
                  done && "bg-primary border-primary text-white",
                  active && "border-primary text-primary bg-surface",
                  !done && !active && "border-border-card text-muted bg-surface",
                )}
              >
                {done ? (
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                ) : i + 1}
              </span>
              {step.label && (
                <span className={clsx("text-exs text-center max-w-[7rem] leading-tight", active ? "text-heading font-body-semibold" : "text-muted")}>
                  {step.label}
                </span>
              )}
            </div>
            {i < steps.length - 1 && (
              <span aria-hidden="true" className={clsx("flex-1 h-0.5 mt-4 mx-2 rounded-full", done ? "bg-primary" : "bg-border-card")} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
