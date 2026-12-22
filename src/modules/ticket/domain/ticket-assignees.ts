import type { TranslationKey } from "@modules/app/i18n/translations";
/** Who a ticket is assigned to: agents and teams, each once. Mirrors the backend's ticket-assignees. */
export type TicketAssigneeType = "agent" | "team";

export interface TicketAssigneeRef {
  type: TicketAssigneeType;
  id: string;
}

/** An assignee as the server names it: an agent (with their photo in lists), or a team by name. */
export type TicketAssigneeView =
  | { type: "agent"; id: string; firstName?: string; lastName?: string; avatarUrl?: string | null }
  | { type: "team"; id: string; name?: string };

export const agentRef = (id: string): TicketAssigneeRef => ({ type: "agent", id });
export const teamRef = (id: string): TicketAssigneeRef => ({ type: "team", id });

/** Only what the server needs to know: the kind and the id. */
export function refsOf(assignees: readonly TicketAssigneeRef[] | undefined): TicketAssigneeRef[] {
  return (assignees ?? []).map((a) => ({ type: a.type, id: a.id }));
}

export function hasAssignees(ticket: { assignees?: readonly TicketAssigneeRef[] }): boolean {
  return (ticket.assignees ?? []).length > 0;
}

export function directAgentIds(ticket: { assignees?: readonly TicketAssigneeRef[] }): string[] {
  return (ticket.assignees ?? []).filter((a) => a.type === "agent").map((a) => a.id);
}

export function isDirectAssignee(ticket: { assignees?: readonly TicketAssigneeRef[] }, userId: string | null | undefined): boolean {
  return !!userId && (ticket.assignees ?? []).some((a) => a.type === "agent" && a.id === userId);
}

/** The name an assignee is shown with: the agent's full name or the team's name. */
export function assigneeName(a: TicketAssigneeView): string {
  return a.type === "agent" ? `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim() : a.name ?? "";
}

/**
 * How the viewer has a ticket of their list: assigned to them, through a team of theirs, or as the
 * one who asked for it. Teams of theirs are only known by the list being theirs ("My tickets").
 */
export function viewerPart(
  ticket: { assignees?: readonly TicketAssigneeView[]; reporterId: string },
  userId: string | null | undefined,
  /** The viewer's teams: only those explain why it is theirs. */
  myTeamIds: readonly string[] = [],
): { kind: "direct" } | { kind: "team"; teams: string[] } | { kind: "requester" } | null {
  if (!userId) return null;
  if (isDirectAssignee(ticket, userId)) return { kind: "direct" };
  if (ticket.reporterId === userId) return { kind: "requester" };
  const teams = (ticket.assignees ?? []).filter((a) => a.type === "team" && myTeamIds.includes(a.id)).map((a) => assigneeName(a));
  return teams.length ? { kind: "team", teams } : null;
}

/** Whether two lists name the same assignees, whatever the order. */
export function sameAssigneeRefs(a: readonly TicketAssigneeRef[], b: readonly TicketAssigneeRef[]): boolean {
  const key = (x: TicketAssigneeRef) => `${x.type}:${x.id}`;
  const left = new Set(a.map(key));
  const right = new Set(b.map(key));
  return left.size === right.size && [...left].every((k) => right.has(k));
}

/** What to say when assigning is refused: an empty team by name of the reason, anything else as given. */
export function assignErrorKey<K extends TranslationKey>(error: unknown, fallback: K): K | "tickets.teamHasNoAgents" {
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  return code === "team-has-no-agents" ? "tickets.teamHasNoAgents" : fallback;
}

/**
 * What letting go of a ticket leaves: who else stays assigned (by name), and which of them are teams
 * of the viewer's, through which they still have it. Nobody left: it goes back to the queue.
 */
export function releaseOutcome(
  assignees: readonly TicketAssigneeView[] | undefined,
  userId: string | null | undefined,
  myTeamIds: readonly string[] = [],
): { stays: string[]; throughTeams: string[] } {
  const rest = (assignees ?? []).filter((a) => !(a.type === "agent" && a.id === userId));
  return {
    stays: rest.map(assigneeName).filter(Boolean),
    throughTeams: rest.filter((a) => a.type === "team" && myTeamIds.includes(a.id)).map(assigneeName).filter(Boolean),
  };
}

/** What the confirmation says before letting go, and the notice after, as the outcome is. */
export function releaseTexts(outcome: { stays: string[]; throughTeams: string[] }, t: (key: TranslationKey) => string): { message: string; done: string } {
  if (!outcome.stays.length) return { message: t("ticketDetail.releaseMessage"), done: t("ticketDetail.released") };
  const message = t("ticketDetail.releaseMessageStays").replace("{names}", outcome.stays.join(", "));
  const still = outcome.throughTeams.length ? ` ${t("ticketDetail.releaseStillYours").replace("{teams}", outcome.throughTeams.join(", "))}` : "";
  return { message: message + still, done: t("ticketDetail.releasedSelf") };
}

/** The teams of a ticket as a list or a card names them beside the avatars: the first one, and how many more. */
export function teamsLabel(assignees: readonly TicketAssigneeView[] | undefined): { first: string; more: number } | null {
  const teams = (assignees ?? []).filter((a) => a.type === "team");
  return teams.length ? { first: assigneeName(teams[0]), more: teams.length - 1 } : null;
}
