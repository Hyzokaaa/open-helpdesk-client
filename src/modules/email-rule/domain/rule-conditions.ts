export type ConditionField = "from" | "subject" | "to";
export type ConditionOperator = "contains" | "equals" | "starts-with" | "ends-with";

/** One test on the email: it passes when the field matches any of the values. */
export interface RuleCondition {
  field: ConditionField;
  operator: ConditionOperator;
  values: string[];
}

/** A line: it passes when any of its conditions passes ("From is X, or Subject contains Y"). */
export interface RuleConditionLine {
  anyOf: RuleCondition[];
}

/** A set of lines that must all pass. A rule matches when any of its sets does. */
export interface RuleConditionSet {
  allOf: RuleConditionLine[];
}

export const CONDITION_FIELDS: ConditionField[] = ["from", "subject", "to"];
export const CONDITION_OPERATORS: ConditionOperator[] = ["contains", "equals", "starts-with", "ends-with"];

export const newCondition = (): RuleCondition => ({ field: "from", operator: "contains", values: [] });
export const newLine = (): RuleConditionLine => ({ anyOf: [newCondition()] });
export const newSet = (): RuleConditionSet => ({ allOf: [newLine()] });

/** Values typed or pasted at once: split on commas, semicolons and line breaks, trimmed, without repeats. */
export function splitValues(text: string): string[] {
  return text.split(/[,;\n]/).map((v) => v.trim()).filter(Boolean);
}

/** The values with the new ones added at the end, skipping any already there (ignoring case). */
export function addValues(values: string[], added: string[]): string[] {
  const result = [...values];
  for (const value of added) {
    if (!result.some((v) => v.toLowerCase() === value.toLowerCase())) result.push(value);
  }
  return result;
}

/** Whether every condition has at least one value, so the rule can be saved. */
export function conditionsComplete(sets: RuleConditionSet[]): boolean {
  return sets.every((set) => set.allOf.length > 0 && set.allOf.every((line) => line.anyOf.length > 0 && line.anyOf.every((c) => c.values.length > 0)));
}

/** The sets to save: empty sets, lines and conditions left aside. */
export function compactConditions(sets: RuleConditionSet[]): RuleConditionSet[] {
  return sets
    .map((set) => ({ allOf: set.allOf.map((line) => ({ anyOf: line.anyOf.filter((c) => c.values.length > 0) })).filter((line) => line.anyOf.length > 0) }))
    .filter((set) => set.allOf.length > 0);
}

/** A list as edited in the values window: trimmed, blanks dropped, repeats (ignoring case) kept once. */
export function cleanValueList(values: string[]): string[] {
  return addValues([], values.map((v) => v.trim()).filter(Boolean));
}

/** The positions of values that repeat an earlier one (ignoring case and spaces around), to mark them. */
export function repeatedValueIndexes(values: string[]): Set<number> {
  const seen = new Set<string>();
  const repeated = new Set<number>();
  values.forEach((value, i) => {
    const key = value.trim().toLowerCase();
    if (!key) return;
    if (seen.has(key)) repeated.add(i);
    else seen.add(key);
  });
  return repeated;
}

/** Alternatives of a line that test the same field the same way, and could be one condition with all their values. */
export interface MergeableAlternatives {
  field: ConditionField;
  operator: ConditionOperator;
  count: number;
}

/** The first group of alternatives in the line that share field and operator, if any. */
export function mergeableAlternatives(line: RuleConditionLine): MergeableAlternatives | null {
  const counts = new Map<string, MergeableAlternatives>();
  for (const c of line.anyOf) {
    const key = `${c.field} ${c.operator}`;
    const group = counts.get(key) ?? { field: c.field, operator: c.operator, count: 0 };
    group.count += 1;
    counts.set(key, group);
  }
  return [...counts.values()].find((g) => g.count > 1) ?? null;
}

/** The line with every group of alternatives that share field and operator folded into its first one. */
export function mergeAlternatives(line: RuleConditionLine): RuleConditionLine {
  const merged: RuleCondition[] = [];
  for (const c of line.anyOf) {
    const same = merged.find((m) => m.field === c.field && m.operator === c.operator);
    if (same) same.values = addValues(same.values, c.values);
    else merged.push({ ...c, values: [...c.values] });
  }
  return { anyOf: merged };
}

/** Lines of a set that must all match but, testing one field for an exact match, start or end, cannot. */
export interface ImpossibleLines {
  field: ConditionField;
  operator: ConditionOperator;
  /** Positions of those lines in the set, in order. */
  lines: number[];
}

/** Only the sender: an email has one, while To/CC can hold several addresses that each match a line. */
const EXCLUSIVE_FIELDS: ConditionField[] = ["from"];
const EXCLUSIVE_OPERATORS: ConditionOperator[] = ["equals", "starts-with", "ends-with"];

/** Whether one address can pass both values: the same one, or one a start (or end) of the other. */
function overlap(operator: ConditionOperator, a: string, b: string): boolean {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  if (operator === "starts-with") return x.startsWith(y) || y.startsWith(x);
  if (operator === "ends-with") return x.endsWith(y) || y.endsWith(x);
  return x === y;
}

/** Whether some address could pass every one of those lines: two of their values overlap. */
function canAllMatch(set: RuleConditionSet, group: ImpossibleLines): boolean {
  const values = group.lines.map((i) => set.allOf[i].anyOf[0].values);
  return values.some((mine, i) => values.slice(i + 1).some((theirs) => mine.some((a) => theirs.some((b) => overlap(group.operator, a, b)))));
}

/**
 * The first group of single-condition lines in the set that share field and operator, if any:
 * joined by "and" they ask for one address to be several at once, as rules carried over from the
 * old format often do ("From starts with a@" and "From starts with b@"…).
 */
export function impossibleLines(set: RuleConditionSet): ImpossibleLines | null {
  const groups = new Map<string, ImpossibleLines>();
  set.allOf.forEach((line, index) => {
    if (line.anyOf.length !== 1) return;
    const c = line.anyOf[0];
    if (!EXCLUSIVE_FIELDS.includes(c.field) || !EXCLUSIVE_OPERATORS.includes(c.operator)) return;
    const key = `${c.field} ${c.operator}`;
    const group = groups.get(key) ?? { field: c.field, operator: c.operator, lines: [] };
    group.lines.push(index);
    groups.set(key, group);
  });
  return [...groups.values()].find((g) => g.lines.length > 1 && !canAllMatch(set, g)) ?? null;
}

/** The set with those lines made one line of one condition holding all their values, where the first of them was. */
export function mergeImpossibleLines(set: RuleConditionSet, group: ImpossibleLines): RuleConditionSet {
  const [first, ...rest] = group.lines;
  const values = cleanValueList(group.lines.flatMap((i) => set.allOf[i].anyOf[0].values));
  return {
    allOf: set.allOf
      .map((line, i) => (i === first ? { anyOf: [{ field: group.field, operator: group.operator, values }] } : line))
      .filter((_, i) => !rest.includes(i)),
  };
}
