import { useId } from "react";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import { readFromHint, readFromHintText, readFromOptions, readFromWarning, type PausedState, type CustomReadFrom, type CustomReadFromProblem, type ReadFromOption } from "@modules/workspace/domain/mailbox-read-from";

interface Props {
  where: "add" | "edit" | "resume";
  option: ReadFromOption;
  onOption: (option: ReadFromOption) => void;
  custom: CustomReadFrom;
  onCustom: (custom: CustomReadFrom) => void;
  /** What is wrong with the typed date, once it should be said (after a submit) */
  problem: CustomReadFromProblem | null;
  /** The saved moment, for "Keep as it is" */
  saved?: string | null;
  /** When it was paused and last read, for "Since it was paused" (resume only) */
  paused?: PausedState;
}

/** "Read emails from": the moment below which the mailbox never reads, with a date and time for "From a date…". */
export default function MailboxReadFrom({ where, option, onOption, custom, onCustom, problem, saved, paused }: Props) {
  const { t } = useTranslation();
  const fmt = useFormatDate();
  const hintId = useId();
  const errorId = useId();
  const dateId = useId();
  const timeId = useId();
  const options = readFromOptions(where, paused);
  const pausedAt = paused?.pausedAt;
  // Follows the option chosen (and the date typed), so it never says the opposite of it
  const hintValue = readFromHint(option, new Date(), { custom, saved });
  const hint = readFromHintText(hintValue, t, fmt);
  const warning = readFromWarning(option, hintValue);

  const label = (o: ReadFromOption) => {
    if (o === "keep") {
      const current = saved ? t("emailAddresses.readFrom.current.from").replace("{date}", fmt(saved)) : t("emailAddresses.readFrom.current.everything");
      return t("emailAddresses.readFrom.option.keep").replace("{current}", current);
    }
    if (o === "since-paused") return t("emailAddresses.readFrom.option.since-paused").replace("{date}", pausedAt ? fmt(pausedAt) : "");
    return t(`emailAddresses.readFrom.option.${o}` as any);
  };
  const describedBy = [problem ? errorId : null, hintId].filter(Boolean).join(" ");

  return (
    <div data-mailbox-field="readFrom" className="mb-4">
      <FormInput label={t("emailAddresses.readFrom.label")} className="!mb-1">
        <Select options={options} label={label} value={(o) => o === option} onChange={onOption} ariaLabel={t("emailAddresses.readFrom.label")} describedBy={describedBy} />
      </FormInput>
      {option === "custom" && (
        <div className="grid grid-cols-2 gap-3 mt-2">
          <div className="flex flex-col">
            <label htmlFor={dateId} className="text-xs text-body mb-1">{t("emailAddresses.readFrom.date")}</label>
            <input
              id={dateId}
              type="date"
              data-mailbox-focus
              value={custom.date}
              onChange={(e) => onCustom({ ...custom, date: e.target.value })}
              aria-invalid={problem ? true : undefined}
              aria-describedby={describedBy}
              className={`${inputClass({ size: "sm", full: true, invalid: !!problem })} px-3 py-1 text-sm focus-visible:ring-2 focus-visible:ring-primary`}
            />
          </div>
          <div className="flex flex-col">
            <label htmlFor={timeId} className="text-xs text-body mb-1">{t("emailAddresses.readFrom.time")}</label>
            <input
              id={timeId}
              type="time"
              value={custom.time}
              onChange={(e) => onCustom({ ...custom, time: e.target.value })}
              aria-invalid={problem === "invalid" || problem === "future" ? true : undefined}
              aria-describedby={describedBy}
              className={`${inputClass({ size: "sm", full: true, invalid: problem === "invalid" || problem === "future" })} px-3 py-1 text-sm focus-visible:ring-2 focus-visible:ring-primary`}
            />
          </div>
        </div>
      )}
      {problem && <p id={errorId} className="text-xs text-red-600 dark:text-red-400 mt-1">{t(`mailbox.fieldError.readFrom.${problem}` as any)}</p>}
      <p id={hintId} className="text-xs text-muted mt-1">
        {hint}
        {warning && (
          <span className="block text-amber-800 dark:text-amber-300 mt-1">{t(warning === "everything" ? "emailAddresses.readFrom.everythingWarning" : "emailAddresses.readFrom.oldWarning")}</span>
        )}
      </p>
    </div>
  );
}
