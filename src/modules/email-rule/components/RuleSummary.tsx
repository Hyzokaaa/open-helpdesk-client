import { Fragment } from "react";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { RuleCondition, RuleConditionSet } from "../domain/rule-conditions";
import { fieldLabelKey, operatorLabelKey } from "./rule-labels";

const Value = ({ children }: { children: string }) => (
  <span className="inline-block px-1.5 py-px mx-0.5 rounded bg-surface border border-border-card text-xs text-body">{children}</span>
);

/** The rule's conditions in plain words, so the admin can check it says what they meant. */
export default function RuleSummary({ sets }: { sets: RuleConditionSet[] }) {
  const { t } = useTranslation();

  const condition = (c: RuleCondition) => (
    <>
      <span className="font-body-semibold text-body">{t(fieldLabelKey(c.field))}</span> {t(operatorLabelKey(c.operator))}
      {c.values.length > 1 && <> {t("emailRules.anyOf")}</>}{" "}
      {c.values.length === 0 ? <Value>…</Value> : c.values.slice(0, 6).map((v) => <Value key={v}>{v}</Value>)}
      {c.values.length > 6 && <span className="text-xs">{t("emailRules.moreValues").replace("{count}", String(c.values.length - 6))}</span>}
    </>
  );

  const sentence = (set: RuleConditionSet) => set.allOf.map((line, li) => {
    const grouped = line.anyOf.length > 1 && set.allOf.length > 1;
    return (
      <Fragment key={li}>
        {li > 0 && <span className="font-body-semibold text-primary"> {t("emailRules.and")} </span>}
        {grouped && "("}
        {line.anyOf.map((c, ci) => (
          <Fragment key={ci}>
            {ci > 0 && <span className="font-body-semibold text-amber-700 dark:text-amber-400"> {t("emailRules.or")} </span>}
            {condition(c)}
          </Fragment>
        ))}
        {grouped && ")"}
      </Fragment>
    );
  });

  return (
    // Read again whole when the conditions change: a part of the sentence alone means nothing
    <div aria-live="polite" aria-atomic="true" className="mt-3 rounded-lg bg-primary-50/60 dark:bg-primary-950/20 border border-primary-100 dark:border-primary-900 px-3 py-2 text-sm text-muted">
      {sets.length === 0 ? (
        <p>{t("emailRules.matchesEvery")}</p>
      ) : sets.length === 1 ? (
        <p><span className="font-body-semibold text-primary">{t("emailRules.matchesWhen")}</span> {sentence(sets[0])}</p>
      ) : (
        <>
          <p className="font-body-semibold text-primary">{t("emailRules.matchesWhenEither")}</p>
          <ul className="mt-1 space-y-1">
            {sets.map((set, si) => (
              <li key={si} className="flex gap-2">
                <span className="w-5 shrink-0 text-right font-body-semibold text-amber-700 dark:text-amber-400">{si > 0 ? t("emailRules.or") : "•"}</span>
                <span>{sentence(set)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
