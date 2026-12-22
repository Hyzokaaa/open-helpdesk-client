import { CUSTOMER_NOTICE_KINDS, type CustomerNoticeKind } from "@modules/shared/domain/customer-notices";
import {
  CUSTOMER_NOTICE_WAYS, EVERYTHING_ON, TEAM_NOTICE_EVENTS, TEAM_NOTICE_WAYS, cleanNoticeChoice, tellsEverything,
  type CustomerNoticeWay, type NoticeChoice, type TeamNoticeEvent, type TeamNoticeWay,
} from "@modules/shared/domain/notice-choice";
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
  /** The sender gets no emails at all: their contact is flagged (value "sender"). */
  | "do-not-email"
  /** What the customer side and the team do not hear of the ticket (customerMuted, customerChannels, teamMuted, teamChannels). */
  | "notifications"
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
  /** Only for notifications: what the customer side is not told of ("all", or kinds such as "received"). */
  customerMuted?: string[] | "all";
  /** Only for notifications: the ways the customer side is not told by. */
  customerChannels?: CustomerNoticeWay[];
  /** Only for notifications: what the team is not told of ("all", or events such as "created"). */
  teamMuted?: TeamNoticeEvent[] | "all";
  /** Only for notifications: the ways the team is not told by. */
  teamChannels?: TeamNoticeWay[];
}

/** The order the actions are offered in. */
export const ACTION_TYPES: RuleActionType[] = [
  "set-organization", "set-department", "assign-to", "set-status", "set-project", "set-priority", "set-category",
  "set-custom-field", "add-tags", "add-participants", "notify", "add-comment", "notifications", "do-not-email", "reject",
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
export const ONCE_PER_RULE: RuleActionType[] = ["assign-to", "add-tags", "add-participants", "notify", "notifications", "do-not-email", "reject"];

/** Actions that can be saved with nothing chosen: reject and do-not-email each do one thing. */
const NO_VALUE: RuleActionType[] = ["reject", "do-not-email"];

export const needsValue = (type: RuleActionType): boolean => !NO_VALUE.includes(type);

/** What a notifications action turns off, for the customer side and for the team: events and ways. */
export interface NotificationSettings {
  customer: NoticeChoice<CustomerNoticeKind, CustomerNoticeWay>;
  team: NoticeChoice<TeamNoticeEvent, TeamNoticeWay>;
}

/**
 * The four values the first version stored, as the settings that do exactly what each did: leaving
 * the customer side out stopped its emails (never what it sees in the app), and leaving the team
 * out held back only the "new ticket" notice.
 */
const NO_EMAILS: NotificationSettings["customer"] = { muted: [], mutedChannels: ["email"] };
const NO_NEW_TICKET: NotificationSettings["team"] = { muted: ["created"], mutedChannels: [] };
const LEGACY_NOTIFICATIONS: Record<string, NotificationSettings> = {
  everyone: { customer: EVERYTHING_ON, team: EVERYTHING_ON },
  "team-only": { customer: NO_EMAILS, team: EVERYTHING_ON },
  "customer-only": { customer: EVERYTHING_ON, team: NO_NEW_TICKET },
  none: { customer: NO_EMAILS, team: NO_NEW_TICKET },
};

/** What a notifications action turns off, also one saved with an old value. */
export function notificationSettingsOf(action: RuleAction): NotificationSettings {
  if (action.customerMuted === undefined && action.teamMuted === undefined && action.value && LEGACY_NOTIFICATIONS[action.value]) {
    return LEGACY_NOTIFICATIONS[action.value];
  }
  return {
    customer: { muted: (action.customerMuted ?? []) as CustomerNoticeKind[] | "all", mutedChannels: action.customerChannels ?? [] },
    team: { muted: action.teamMuted ?? [], mutedChannels: action.teamChannels ?? [] },
  };
}

/** The action with these settings, as it is saved. */
export function withNotifications(action: RuleAction, settings: NotificationSettings): RuleAction {
  const customer = cleanNoticeChoice(settings.customer, CUSTOMER_NOTICE_KINDS, CUSTOMER_NOTICE_WAYS);
  const team = cleanNoticeChoice(settings.team, TEAM_NOTICE_EVENTS, TEAM_NOTICE_WAYS);
  return { type: action.type, customerMuted: customer.muted, customerChannels: customer.mutedChannels, teamMuted: team.muted, teamChannels: team.mutedChannels };
}

/**
 * What an action starts with when its type is chosen: do-not-email has only one value, "sender";
 * notifications start by telling the agents of nothing, what it is most often added for.
 */
export function startFields(type: RuleActionType): Partial<RuleAction> {
  const cleared: Partial<RuleAction> = {
    value: undefined, fieldId: undefined, countInMetrics: undefined, notifyTeam: undefined,
    customerMuted: undefined, customerChannels: undefined, teamMuted: undefined, teamChannels: undefined,
  };
  if (type === "do-not-email") return { ...cleared, value: "sender" };
  if (type === "notifications") return { ...cleared, customerMuted: [], customerChannels: [], teamMuted: "all", teamChannels: [] };
  return cleared;
}

/** The action keeps every email about the ticket from the customer side. */
export function stopsCustomerEmails(action: RuleAction): boolean {
  if (action.type === "do-not-email") return true;
  if (action.type !== "notifications") return false;
  const { customer } = notificationSettingsOf(action);
  return customer.muted === "all" || customer.mutedChannels.includes("email");
}

/** The action keeps the team from hearing of something about the ticket. */
export function silencesTeam(action: RuleAction): boolean {
  return action.type === "notifications" && !tellsEverything(notificationSettingsOf(action).team);
}

/** The action keeps the "new ticket" notice from the team, from everyone or on some way. */
export function keepsNewTicketFromTeam(action: RuleAction): boolean {
  if (action.type !== "notifications") return false;
  const { team } = notificationSettingsOf(action);
  return team.muted === "all" || team.muted.includes("created") || team.mutedChannels.length > 0;
}

/** Whether the action says all it needs to be saved: its value, and for a custom field which one. */
export function actionComplete(action: RuleAction): boolean {
  if (!needsValue(action.type)) return true;
  if (action.type === "notifications") return true;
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

/** Who a notify action tells, or an assign action gives the ticket to: an agent, a team or everyone in a department. */
export type NotifyTarget = { kind: "user" | "team" | "department"; id: string };

/** The targets of a notify value ("user:1,team:2,department:3"); anything else is left aside. */
export function notifyTargets(value: string | undefined): NotifyTarget[] {
  return listValue(value).flatMap((item) => {
    const [kind, ...rest] = item.split(":");
    const id = rest.join(":");
    return (kind === "user" || kind === "team" || kind === "department") && id ? [{ kind, id }] : [];
  });
}

/** Who an assign action gives the ticket to: agents by their bare id, as rules always saved them, and "team:<id>". */
export function assignTargets(value: string | undefined): NotifyTarget[] {
  return listValue(value).map((item) => (item.startsWith("team:") ? { kind: "team", id: item.slice(5) } : { kind: "user", id: item }));
}

export const assignItem = (target: NotifyTarget): string => (target.kind === "team" ? `team:${target.id}` : target.id);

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
