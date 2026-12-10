export type RuleActionType =
  | "reject"
  | "set-department"
  | "set-priority"
  | "set-category"
  | "add-tags"
  | "assign-to"
  | "set-organization"
  | "set-status"
  | "set-project"
  | "set-custom-field"
  | "notify"
  | "add-participants"
  | "do-not-email"
  /** An automatic message on the new ticket, with this text (value). */
  | "add-comment";

export interface RuleAction {
  type: RuleActionType;
  value?: string;
  /** Only for set-custom-field: the field the value goes in. */
  fieldId?: string;
  /** Only for set-status to a resolved status: the ticket still counts in the reports. */
  countInMetrics?: boolean;
  /** Only for set-status to a resolved status: the team is told of the new ticket. */
  notifyTeam?: boolean;
}

/** The order the actions are offered in. */
export const ACTION_TYPES: RuleActionType[] = [
  "set-organization", "set-department", "assign-to", "set-status", "set-project", "set-priority", "set-category",
  "set-custom-field", "add-tags", "add-participants", "notify", "add-comment", "do-not-email", "reject",
];

/** The longest text an "add comment" action may carry (the server's limit). */
export const MAX_COMMENT_TEXT = 5000;

/** Actions that set one field of the ticket: a later one overwrites an earlier one. */
const SINGLE_VALUE: RuleActionType[] = [
  "set-department", "set-priority", "set-category", "assign-to", "set-organization", "set-status", "set-project", "set-custom-field",
];

export const setsSingleValue = (type: RuleActionType): boolean => SINGLE_VALUE.includes(type);

/**
 * Actions offered once per rule: lists (tags, people told, participants) gather in one action, and
 * rejecting or stopping emails twice means nothing.
 */
export const ONCE_PER_RULE: RuleActionType[] = ["add-tags", "add-participants", "notify", "do-not-email", "reject"];

/** Actions that can be saved with nothing chosen: reject does one thing, do-not-email defaults to this ticket. */
const NO_VALUE: RuleActionType[] = ["reject", "do-not-email"];

export const needsValue = (type: RuleActionType): boolean => !NO_VALUE.includes(type);

/** How far a do-not-email action reaches: this ticket alone, or every ticket of the sender (the contact is flagged). */
export type DoNotEmailScope = "ticket" | "sender";

/** The scope of a do-not-email action; one saved without a value reaches only its ticket. */
export const doNotEmailScope = (action: RuleAction): DoNotEmailScope => (action.value === "sender" ? "sender" : "ticket");

/** Whether the action says all it needs to be saved: its value, and for a custom field which one. */
export function actionComplete(action: RuleAction): boolean {
  if (!needsValue(action.type)) return true;
  if (action.type === "set-custom-field" && !action.fieldId) return false;
  return !!action.value;
}

/**
 * What an action sets, to tell when two overwrite each other: its type, and for a custom field
 * the field too, as two fields never overwrite each other. Null when it does not say yet.
 */
function overwriteKey(action: RuleAction): string | null {
  if (!setsSingleValue(action.type)) return null;
  if (action.type !== "set-custom-field") return action.type;
  return action.fieldId ? `${action.type}:${action.fieldId}` : null;
}

export interface RuleWithActions {
  id: string;
  name: string;
  isActive: boolean;
  stopProcessing: boolean;
  actions: RuleAction[];
}

/** Why an action may end up overwritten, or overwrite another. */
export type OverwriteWarning =
  | { kind: "earlier-in-rule" }
  | { kind: "rule-above"; ruleName: string; aboveStops: boolean };

/**
 * For each action of the rule being edited, what it may overwrite: the same field set earlier in
 * this rule, or set by an active rule above it. Nothing is blocked; the admin is only told.
 */
export function overwriteWarnings(
  actions: RuleAction[],
  rulesAbove: RuleWithActions[],
): (OverwriteWarning | null)[] {
  return actions.map((action, index) => {
    const key = overwriteKey(action);
    if (!key) return null;
    if (actions.slice(0, index).some((a) => overwriteKey(a) === key)) return { kind: "earlier-in-rule" };
    // The closest rule above that sets the same field is the one this rule overwrites
    const above = [...rulesAbove].reverse().find((r) => r.isActive && r.actions.some((a) => overwriteKey(a) === key));
    return above ? { kind: "rule-above", ruleName: above.name, aboveStops: above.stopProcessing } : null;
  });
}

/** A list value (tags, people, a multi-choice field) as its items. */
export function listValue(value: string | undefined): string[] {
  return (value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
}

/** Who a notify action tells: a team member or everyone in a department. */
export type NotifyTarget = { kind: "user" | "department"; id: string };

/** The targets of a notify value ("user:1,department:2"); anything else is left aside. */
export function notifyTargets(value: string | undefined): NotifyTarget[] {
  return listValue(value).flatMap((item) => {
    const [kind, ...rest] = item.split(":");
    const id = rest.join(":");
    return (kind === "user" || kind === "department") && id ? [{ kind, id }] : [];
  });
}

export const notifyItem = (target: NotifyTarget): string => `${target.kind}:${target.id}`;

/** What a status does, as far as the rules care. */
export interface RuleStatus {
  id: string;
  behaviour: string;
  isActive: boolean;
}

/** Statuses a rule can put a ticket in: the active ones, a resolved one too (see resolvesTicket). */
export function statusesForRules<T extends RuleStatus>(statuses: T[]): T[] {
  return statuses.filter((s) => s.isActive);
}

/** Whether this set-status action resolves the ticket on arrival: it then asks whether it counts in the reports. */
export function resolvesTicket(action: RuleAction, statuses: RuleStatus[]): boolean {
  if (action.type !== "set-status" || !action.value) return false;
  return statuses.find((s) => s.id === action.value)?.behaviour === "resolved";
}

/** Behaviours that mean someone works on the ticket. */
const WORK_BEHAVIOURS = ["pending", "in-progress", "waiting"];

/**
 * Whether this set-status action puts the ticket in a work status while the rule assigns nobody:
 * the ticket then stays in the queue and the admins are told.
 */
export function leavesUnassigned(action: RuleAction, actions: RuleAction[], statuses: RuleStatus[]): boolean {
  if (action.type !== "set-status" || !action.value) return false;
  const status = statuses.find((s) => s.id === action.value);
  if (!status || !WORK_BEHAVIOURS.includes(status.behaviour)) return false;
  return !actions.some((a) => a.type === "assign-to" && !!a.value);
}
