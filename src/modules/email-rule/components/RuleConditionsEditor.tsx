import { useEffect, useRef } from "react";
import clsx from "clsx";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import {
  CONDITION_FIELDS,
  CONDITION_OPERATORS,
  impossibleLines,
  mergeAlternatives,
  mergeImpossibleLines,
  mergeableAlternatives,
  newCondition,
  newLine,
  newSet,
  type RuleCondition,
  type RuleConditionSet,
} from "../domain/rule-conditions";
import ValueChipsInput from "./ValueChipsInput";
import { RowIconButton, TrashIcon } from "./RuleIcons";
import { fieldLabelKey, operatorLabelKey } from "./rule-labels";

interface Props {
  sets: RuleConditionSet[];
  onChange: (sets: RuleConditionSet[]) => void;
}

/**
 * The conditions of a rule, read as sentences: each line ("Where … and …") must match, a line
 * with "+ or" alternatives matches on any of them, and further sets ("Or where…") are other
 * ways for the email to match.
 */
export default function RuleConditionsEditor({ sets, onChange }: Props) {
  const { t } = useTranslation();
  const several = sets.length > 1;
  const rootRef = useRef<HTMLDivElement>(null);
  // A merge removes the button pressed (and the rows it stood by): focus the merged line's values instead of the page
  const focusLine = useRef<string | null>(null);

  useEffect(() => {
    const line = focusLine.current;
    if (!line) return;
    focusLine.current = null;
    rootRef.current?.querySelector<HTMLElement>(`[data-line="${line}"] [data-values-button]`)?.focus();
  }, [sets]);

  const update = (si: number, li: number, ci: number, patch: Partial<RuleCondition>) =>
    onChange(sets.map((s, i) => i !== si ? s : {
      allOf: s.allOf.map((l, j) => j !== li ? l : { anyOf: l.anyOf.map((c, k) => k !== ci ? c : { ...c, ...patch }) }),
    }));

  const addAlternative = (si: number, li: number) =>
    onChange(sets.map((s, i) => i !== si ? s : {
      allOf: s.allOf.map((l, j) => j !== li ? l : { anyOf: [...l.anyOf, newCondition()] }),
    }));

  const mergeLine = (si: number, li: number) => {
    focusLine.current = `${si}-${li}`;
    onChange(sets.map((s, i) => i !== si ? s : { allOf: s.allOf.map((l, j) => (j !== li ? l : mergeAlternatives(l))) }));
  };

  const mergeLines = (si: number) => {
    // The lines become one, where the first of them was
    const first = impossibleLines(sets[si])?.lines[0];
    if (first !== undefined) focusLine.current = `${si}-${first}`;
    onChange(sets.map((s, i) => {
      const group = i === si ? impossibleLines(s) : null;
      return group ? mergeImpossibleLines(s, group) : s;
    }));
  };

  const addLine = (si: number) => onChange(sets.map((s, i) => i !== si ? s : { allOf: [...s.allOf, newLine()] }));

  /** Removing the last condition of a line removes the line, and the last line of a set the set. */
  const removeCondition = (si: number, li: number, ci: number) => {
    const next = sets
      .map((s, i) => i !== si ? s : {
        allOf: s.allOf
          .map((l, j) => j !== li ? l : { anyOf: l.anyOf.filter((_, k) => k !== ci) })
          .filter((l) => l.anyOf.length > 0),
      })
      .filter((s) => s.allOf.length > 0);
    onChange(next.length > 0 ? next : [newSet()]);
  };

  const removeSet = (si: number) => {
    const next = sets.filter((_, i) => i !== si);
    onChange(next.length > 0 ? next : [newSet()]);
  };

  /** The condition's place in the whole rule, counted from 1: names its selects, which have no visible label. */
  const conditionNumber = (si: number, li: number, ci: number) =>
    sets.slice(0, si).reduce((n, s) => n + s.allOf.reduce((m, l) => m + l.anyOf.length, 0), 0)
    + sets[si].allOf.slice(0, li).reduce((m, l) => m + l.anyOf.length, 0) + ci + 1;

  const conditionRow = (si: number, li: number, ci: number, condition: RuleCondition, connector: string, lastOfLine: boolean, inFrame = false) => (
    <div key={ci} className="flex items-start gap-2">
      <span className={clsx(inFrame ? "w-6" : "w-12", "shrink-0 text-right text-sm leading-8 font-body-semibold", ci > 0 ? "text-amber-700 dark:text-amber-400" : "text-primary")}>
        {connector}
      </span>
      <div className="w-32 shrink-0">
        <Select
          options={CONDITION_FIELDS}
          label={(f) => t(fieldLabelKey(f))}
          value={(f) => f === condition.field}
          onChange={(f) => update(si, li, ci, { field: f })}
          ariaLabel={t("emailRules.conditionField").replace("{n}", String(conditionNumber(si, li, ci)))}
          searchable={false}
          size="sm"
        />
      </div>
      <div className="w-36 shrink-0">
        <Select
          options={CONDITION_OPERATORS}
          label={(o) => t(operatorLabelKey(o))}
          value={(o) => o === condition.operator}
          onChange={(o) => update(si, li, ci, { operator: o })}
          ariaLabel={t("emailRules.conditionOperator").replace("{n}", String(conditionNumber(si, li, ci)))}
          searchable={false}
          size="sm"
        />
      </div>
      <ValueChipsInput
        values={condition.values}
        onChange={(values) => update(si, li, ci, { values })}
        label={`${t(fieldLabelKey(condition.field))} · ${t(operatorLabelKey(condition.operator))}`}
      />
      {lastOfLine ? (
        <button
          type="button"
          onClick={() => addAlternative(si, li)}
          title={t("emailRules.addOrHint")}
          className="shrink-0 h-8 px-2 rounded-md border border-dashed border-border-input text-xs text-muted hover:text-amber-700 hover:border-amber-400 cursor-pointer"
        >
          + {t("emailRules.addOr")}
        </button>
      ) : (
        <span className="shrink-0 w-[42px]" />
      )}
      <RowIconButton label={t("emailRules.removeCondition")} onClick={() => removeCondition(si, li, ci)}>
        <TrashIcon />
      </RowIconButton>
    </div>
  );

  const setBody = (set: RuleConditionSet, si: number) => {
    // Lines joined by "and" that ask one address to be several at once: offer them as alternatives
    const impossible = impossibleLines(set);
    return (
    <div className="space-y-2">
      {set.allOf.map((line, li) => {
        const hint = impossible && impossible.lines[0] === li && (
          <div className="ml-14 mr-10 flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200">
            <span>{t("emailRules.impossibleLinesHint").replace("{count}", String(impossible.lines.length))}</span>
            <button type="button" onClick={() => mergeLines(si)} className="ml-auto rounded border border-amber-400 bg-surface px-2 py-0.5 font-body-semibold text-amber-800 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900 cursor-pointer">
              {t("emailRules.makeOneRow")}
            </button>
          </div>
        );
        const lead = li === 0 ? t("emailRules.where") : t("emailRules.and");
        const last = line.anyOf.length - 1;
        // A single condition keeps the same columns as a framed group, so every row lines up
        if (line.anyOf.length === 1)
          return (
            <div key={li} data-line={`${si}-${li}`} className="space-y-2">
              {hint}
              <div className="flex items-start gap-2">
              <span className="w-12 shrink-0 text-right text-sm leading-8 font-body-semibold text-primary">{lead}</span>
              <div className="flex-1 min-w-0 border border-transparent pr-1">{conditionRow(si, li, 0, line.anyOf[0], "", true, true)}</div>
              </div>
            </div>
          );
        // The lead ("Where" / "and") joins the whole group to the line above, so it stays outside the frame
        const rows = line.anyOf.map((c, ci) => conditionRow(si, li, ci, c, ci === 0 ? "" : t("emailRules.or"), ci === last, true));
        // Several rows testing the same field the same way read better as one with all their values
        const mergeable = mergeableAlternatives(line);
        return (
          <div key={li} data-line={`${si}-${li}`} className="flex items-start gap-2">
            <span className="w-12 shrink-0 text-right text-sm leading-8 font-body-semibold text-primary mt-3">{lead}</span>
            <div className="relative flex-1 min-w-0 rounded-lg border border-amber-300 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-800 pt-3 pb-2 pr-1 space-y-2">
            <span className="absolute -top-2 left-3 px-1.5 text-[10px] font-body-bold uppercase tracking-wide rounded bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
              {t("emailRules.eitherOfThese")}
            </span>
            {mergeable && (
              <div className="mx-2 mb-1 flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200">
                <span>
                  {t("emailRules.mergeHint")
                    .replace("{count}", String(mergeable.count))
                    .replace("{condition}", `${t(fieldLabelKey(mergeable.field))} ${t(operatorLabelKey(mergeable.operator))}`)}
                </span>
                <button type="button" onClick={() => mergeLine(si, li)} className="ml-auto rounded border border-amber-400 bg-surface px-2 py-0.5 font-body-semibold text-amber-800 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900 cursor-pointer">
                  {t("emailRules.merge")}
                </button>
              </div>
            )}
            {rows}
            </div>
          </div>
        );
      })}
      <button type="button" onClick={() => addLine(si)} className="ml-14 text-xs font-body-semibold text-primary hover:underline cursor-pointer">
        + {t("emailRules.addLine")}
      </button>
    </div>
    );
  };

  return (
    <div ref={rootRef}>
      {!several ? (
        <>
          <p className="text-sm text-muted mb-2">{t("emailRules.conditionsIntro")}</p>
          {setBody(sets[0], 0)}
        </>
      ) : (
        sets.map((set, si) => (
          <div key={si}>
            {si > 0 && (
              <div className="flex items-center gap-3 my-3" aria-hidden="true">
                <span className="flex-1 h-px bg-amber-300 dark:bg-amber-800" />
                <span className="px-3 py-0.5 rounded-full bg-amber-600 text-white text-xs font-body-bold uppercase">{t("emailRules.or")}</span>
                <span className="flex-1 h-px bg-amber-300 dark:bg-amber-800" />
              </div>
            )}
            <div className="rounded-lg border border-border-card bg-surface p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm text-body">{si === 0 ? t("emailRules.conditionsIntro") : t("emailRules.orWhere")}</p>
                <button type="button" onClick={() => removeSet(si)} className="remove-set inline-flex items-center gap-1 text-xs text-muted hover:text-red-600 cursor-pointer">
                  <TrashIcon className="w-3.5 h-3.5" /> {t("emailRules.removeSet")}
                </button>
              </div>
              {setBody(set, si)}
            </div>
          </div>
        ))
      )}
      <button type="button" onClick={() => onChange([...sets, newSet()])} className="mt-3 text-xs text-muted hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer">
        + {t("emailRules.addSet")}
      </button>
    </div>
  );
}
