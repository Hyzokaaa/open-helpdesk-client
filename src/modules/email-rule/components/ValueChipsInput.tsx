import { useState } from "react";
import useTranslation from "@modules/app/i18n/useTranslation";
import ValuesModal from "./ValuesModal";

/** How many values the row shows before the rest fold into "+N more". */
const VISIBLE_VALUES = 4;

interface Props {
  values: string[];
  onChange: (values: string[]) => void;
  /** What these values are for: "From · starts with", the window's title and the row's name. */
  label: string;
}

/**
 * The values of a condition in its row: the first few as chips and "+N more". A click anywhere
 * opens the values window, where they are added, corrected and removed.
 */
export default function ValueChipsInput({ values, onChange, label }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const hidden = Math.max(0, values.length - VISIBLE_VALUES);

  return (
    <>
      <button
        type="button"
        data-values-button
        onClick={() => setOpen(true)}
        aria-label={`${label}: ${values.length > 0 ? values.join(", ") : t("emailRules.addValues")}`}
        className="group flex-1 min-w-0 flex flex-wrap items-center gap-1 min-h-8 px-1.5 py-1 rounded-md border border-border-input bg-surface text-left cursor-pointer hover:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
      >
        {values.length === 0 ? (
          <span className="px-1 text-sm text-subtle">{t("emailRules.addValues")}</span>
        ) : (
          <>
            {values.length > 1 && (
              <span className="text-exs font-body-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                {t("emailRules.anyOf")}
              </span>
            )}
            {values.slice(0, VISIBLE_VALUES).map((value) => (
              <span key={value} className="max-w-[14rem] truncate px-2 py-0.5 rounded bg-surface-hover border border-border-card text-xs text-body">
                {value}
              </span>
            ))}
            {hidden > 0 && <span className="px-1 text-xs font-body-semibold text-primary">{t("emailRules.moreValues").replace("{count}", String(hidden))}</span>}
          </>
        )}
        <span className="ml-auto px-1.5 text-xs text-subtle group-hover:text-primary">✎ {t("emailRules.editValues")}</span>
      </button>
      {open && (
        <ValuesModal
          title={label}
          values={values}
          onApply={(next) => {
            onChange(next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
