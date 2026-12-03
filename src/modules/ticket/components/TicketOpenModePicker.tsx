import { useId } from "react";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import { TICKET_OPEN_MODES, type TicketOpenMode } from "../domain/ticket-open-mode";

interface Props {
  /** The chosen mode; null means "the level above" (only offered with `inherited`). */
  value: TicketOpenMode | null;
  /**
   * The first choice keeps the level above: its label and the mode it gives now, drawn like the
   * others; without one (a person's choice, each workspace deciding its own) a line says so instead.
   */
  inherited?: { label: string; mode?: TicketOpenMode; hint?: string };
  disabled?: boolean;
  onChange: (mode: TicketOpenMode | null) => void;
}

/** A small drawing of a ticket open: in a panel floating over the dimmed list, or filling the page. */
function Sketch({ mode }: { mode: TicketOpenMode }) {
  return (
    <svg viewBox="0 0 96 56" className="w-24 h-14 shrink-0" aria-hidden="true">
      <rect x="0.5" y="0.5" width="95" height="55" rx="4" className="fill-surface stroke-border-card" />
      {mode === "panel" ? (
        <>
          {/* The list behind, dimmed */}
          {[8, 17, 26, 35, 44].map((y) => <rect key={y} x="6" y={y} width="84" height="4" rx="2" className="fill-border-card" />)}
          <rect x="0.5" y="0.5" width="95" height="55" rx="4" className="fill-heading/25" />
          {/* The ticket in a panel over it */}
          <rect x="14" y="7" width="68" height="42" rx="3" className="fill-surface stroke-primary" />
          <rect x="19" y="12" width="28" height="4" rx="2" className="fill-primary/60" />
          <rect x="19" y="21" width="32" height="3" rx="1.5" className="fill-primary/30" />
          <rect x="19" y="27" width="28" height="3" rx="1.5" className="fill-primary/30" />
          <rect x="58" y="21" width="19" height="23" rx="2" className="fill-primary/20" />
        </>
      ) : (
        <>
          <rect x="4" y="4" width="88" height="48" rx="3" className="fill-primary/15 stroke-primary" />
          <rect x="10" y="10" width="40" height="4" rx="2" className="fill-primary/60" />
          <rect x="10" y="19" width="56" height="3" rx="1.5" className="fill-primary/30" />
          <rect x="10" y="25" width="50" height="3" rx="1.5" className="fill-primary/30" />
          <rect x="72" y="10" width="14" height="36" rx="2" className="fill-primary/25" />
        </>
      )}
    </svg>
  );
}

/** Where tickets open, as radio cards with a drawing of each. */
export default function TicketOpenModePicker({ value, inherited, disabled, onChange }: Props) {
  const { t } = useTranslation();
  const name = useId();
  const choices: { key: string; mode?: TicketOpenMode; hint?: string; chosen: TicketOpenMode | null; label: string }[] = [
    ...(inherited ? [{ key: "inherited", mode: inherited.mode, hint: inherited.hint, chosen: null, label: inherited.label }] : []),
    ...TICKET_OPEN_MODES.map((mode) => ({ key: mode, mode, chosen: mode, label: t(`ticketOpenMode.${mode}`) })),
  ];

  return (
    <fieldset disabled={disabled} className={clsx("grid grid-cols-1 gap-2", inherited ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
      <legend className="sr-only">{t("ticketOpenMode.title")}</legend>
      {choices.map((choice) => {
        const checked = value === choice.chosen;
        return (
          <label
            key={choice.key}
            className={clsx(
              "flex flex-col gap-2 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40",
              checked ? "border-primary bg-primary/5" : "border-border-card hover:bg-surface-hover",
              disabled && "opacity-60 cursor-default",
            )}
          >
            <span className="flex items-center gap-2">
              <input type="radio" name={name} checked={checked} onChange={() => onChange(choice.chosen)} className="accent-primary" />
              <span className="text-sm text-body font-body-medium">{choice.label}</span>
            </span>
            {choice.mode ? (
              <span className="ps-5"><Sketch mode={choice.mode} /></span>
            ) : (
              <span className="ps-5 text-exs text-muted">{choice.hint}</span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
