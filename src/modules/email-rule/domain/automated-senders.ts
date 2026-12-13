import { addValues, type RuleConditionSet } from "./rule-conditions";
import { stopsCustomerEmails, type RuleAction } from "./rule-actions";

/** Senders that are machines: writing back to them only bounces. */
export const AUTOMATED_SENDERS = ["noreply@", "no-reply@", "no_reply@", "mailer-daemon@", "postmaster@", "bounce@"];

interface RuleLike {
  name: string;
  conditions: RuleConditionSet[];
  actions: RuleAction[];
}

/** A rule that already deals with automated senders: it rejects them, or never writes to them. */
const filtersSenders = (rule: RuleLike) => rule.actions.some((a) => a.type === "reject" || stopsCustomerEmails(a));

/**
 * The automated senders no rule deals with yet, looking at the "From" values of every rule that
 * rejects or stops emails, whatever it is called, so the common filters are never added twice.
 */
export function missingAutomatedSenders(rules: RuleLike[]): string[] {
  const filtering = rules.filter(filtersSenders);
  // A rule with no conditions matches every email: nothing is left to add
  if (filtering.some((r) => r.conditions.length === 0)) return [];
  const covered = new Set(
    filtering
      .flatMap((r) => r.conditions)
      .flatMap((s) => s.allOf)
      .flatMap((l) => l.anyOf)
      .filter((c) => c.field === "from")
      .flatMap((c) => c.values.map((v) => v.toLowerCase())),
  );
  return AUTOMATED_SENDERS.filter((s) => !covered.has(s));
}

/** The common filter as a new rule's conditions: the sender starts with any of them. */
export const automatedSendersConditions = (senders: string[]): RuleConditionSet[] => [
  { allOf: [{ anyOf: [{ field: "from", operator: "starts-with", values: senders }] }] },
];

/** The rule the common filters extend: the one by that name that stops emails, if there is one. */
export function automatedSendersRule<T extends RuleLike>(rules: T[], name: string): T | undefined {
  return rules.find((r) => r.name === name && r.actions.some(stopsCustomerEmails) && r.conditions.length > 0);
}

/**
 * The conditions with the senders added, matching more emails and never fewer: into a "From
 * starts with" alternative of a set that is a single line (where more values only widen it), or
 * else as a set of their own.
 */
export function withAutomatedSenders(sets: RuleConditionSet[], senders: string[]): RuleConditionSet[] {
  const index = sets.findIndex((s) => s.allOf.length === 1 && s.allOf[0].anyOf.some((c) => c.field === "from" && c.operator === "starts-with"));
  if (index < 0) return [...sets, ...automatedSendersConditions(senders)];
  return sets.map((set, i) => {
    if (i !== index) return set;
    let done = false;
    return {
      allOf: [{
        anyOf: set.allOf[0].anyOf.map((c) => {
          if (done || c.field !== "from" || c.operator !== "starts-with") return c;
          done = true;
          return { ...c, values: addValues(c.values, senders) };
        }),
      }],
    };
  });
}
