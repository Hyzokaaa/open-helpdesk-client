import type { TicketStatusBehaviour, TicketStatusDto } from "../services/ticket-status.service";
import { nameIn } from "@modules/app/i18n/localized-name";

/** The behaviours, in the order a ticket goes through them. */
export const BEHAVIOUR_ORDER: TicketStatusBehaviour[] = ["open", "pending", "in-progress", "waiting", "resolved", "discarded"];

/** The palette a status can take, as the server accepts it, with the shade each shows. */
export const TICKET_STATUS_COLORS: Record<string, string> = {
  red: "#ef4444",
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#3b82f6",
  purple: "#a855f7",
  pink: "#ec4899",
  teal: "#14b8a6",
  orange: "#f97316",
  gray: "#6b7280",
};

export const TICKET_STATUS_COLOR_TOKENS = Object.keys(TICKET_STATUS_COLORS);

/** The shade of a colour token; an unknown one reads as gray rather than not at all. */
export function statusColorHex(color: string): string {
  return TICKET_STATUS_COLORS[color] ?? TICKET_STATUS_COLORS.gray;
}

export const MAX_TICKET_STATUSES = 50;
export const MAX_TICKET_STATUS_NAME_LENGTH = 48;

/**
 * What a status is called for the reader: its name in their language when it has one, else as
 * written; one not known (null name) reads as its behaviour.
 */
export function ticketStatusLabel(
  status: { name: string | null; behaviour: string; translations?: Record<string, string> | null },
  t: (key: string) => string,
  lang: string,
): string {
  return status.name === null ? t(`enum.status.${status.behaviour}`) : nameIn({ name: status.name, translations: status.translations }, lang);
}

export interface BehaviourGroup {
  behaviour: TicketStatusBehaviour;
  statuses: TicketStatusDto[];
}

/** The statuses under each behaviour shown, in behaviour order and by position within each. */
export function groupByBehaviour(statuses: TicketStatusDto[]): BehaviourGroup[] {
  const sorted = [...statuses].sort((a, b) => a.position - b.position);
  return BEHAVIOUR_ORDER.map((behaviour) => ({ behaviour, statuses: sorted.filter((s) => s.behaviour === behaviour) }));
}

/**
 * The whole order after moving a status up or down among those of its behaviour, or null when it
 * is already first or last there. The server takes the whole order, so the other behaviours keep theirs.
 */
export function moveWithinBehaviour(statuses: TicketStatusDto[], id: string, direction: -1 | 1): string[] | null {
  const ordered = [...statuses].sort((a, b) => a.position - b.position);
  const index = ordered.findIndex((s) => s.id === id);
  if (index < 0) return null;
  const behaviour = ordered[index].behaviour;
  let neighbour = index + direction;
  while (neighbour >= 0 && neighbour < ordered.length && ordered[neighbour].behaviour !== behaviour) neighbour += direction;
  if (neighbour < 0 || neighbour >= ordered.length) return null;
  [ordered[index], ordered[neighbour]] = [ordered[neighbour], ordered[index]];
  return ordered.map((s) => s.id);
}

/** Where the tickets of a status can go when it is deleted: the other active statuses of its behaviour, the default first. */
export function moveTargets(statuses: TicketStatusDto[], status: TicketStatusDto): TicketStatusDto[] {
  return statuses
    .filter((s) => s.id !== status.id && s.behaviour === status.behaviour && s.isActive)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.position - b.position);
}

/** Why a status cannot be deactivated (a translation key), or null when it can. */
export function deactivateBlocker(statuses: TicketStatusDto[], status: TicketStatusDto): string | null {
  if (status.isDefault) return "ticketStatuses.cannotDeactivateDefault";
  const otherActive = statuses.some((s) => s.id !== status.id && s.behaviour === status.behaviour && s.isActive);
  return otherActive ? null : "ticketStatuses.cannotDeactivateLast";
}

/** Why a status cannot be deleted (a translation key), or null when it can. */
export function deleteBlocker(status: TicketStatusDto): string | null {
  if (status.isSystem) return "ticketStatuses.cannotDeleteSystem";
  if (status.isDefault) return "ticketStatuses.cannotDeleteDefault";
  return null;
}

/** Whether another status already has this name, ignoring case and spaces around. */
export function isNameTaken(statuses: TicketStatusDto[], name: string, exceptId?: string): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return !!wanted && statuses.some((s) => s.id !== exceptId && s.name.toLocaleLowerCase() === wanted);
}

/** What a ticket's status shows: its name (null while not known: its behaviour), behaviour and colour. */
export type ShownStatus = Pick<TicketStatusDto, "behaviour" | "color" | "translations"> & { name: string | null; id: string | null; isActive: boolean };

/** The colour each behaviour's seeded status starts with, for a status not loaded yet. */
const BEHAVIOUR_COLORS: Record<string, string> = {
  open: "yellow", pending: "gray", "in-progress": "blue", waiting: "purple", resolved: "green", discarded: "red",
};

/**
 * A ticket's status as the workspace has it; while the statuses load, or for one this person
 * cannot see, it reads as its behaviour, in the seeded colour.
 */
export function statusOf(ticket: { status: string; statusId?: string | null }, byId: Map<string, TicketStatusDto>): ShownStatus {
  const found = ticket.statusId ? byId.get(ticket.statusId) : undefined;
  if (found) return found;
  return {
    id: ticket.statusId ?? null,
    name: null,
    behaviour: ticket.status as TicketStatusBehaviour,
    color: BEHAVIOUR_COLORS[ticket.status] ?? "gray",
    isActive: true,
  };
}

/**
 * The statuses a ticket can be moved to: active ones of the behaviours allowed, in the order the
 * behaviours go and by position within each. The one it has stays listed even when deactivated,
 * so a picker can show where it is.
 */
export function statusesFor(statuses: TicketStatusDto[], behaviours: readonly string[], currentId?: string | null): TicketStatusDto[] {
  return BEHAVIOUR_ORDER
    .filter((b) => behaviours.includes(b))
    .flatMap((b) => statuses
      .filter((s) => s.behaviour === b && (s.isActive || s.id === currentId))
      .sort((a, c) => a.position - c.position));
}

/** The default status of a behaviour. */
export function defaultStatusOf(statuses: TicketStatusDto[], behaviour: string): TicketStatusDto | undefined {
  return statuses.find((s) => s.behaviour === behaviour && s.isDefault);
}

/**
 * The statuses a filter offers: the active ones, and a deactivated one while tickets are on it (or
 * when the count is not known: only who manages the statuses sees it), in behaviour order.
 */
export function filterableStatuses(statuses: TicketStatusDto[]): TicketStatusDto[] {
  return BEHAVIOUR_ORDER.flatMap((b) => statuses
    .filter((s) => s.behaviour === b && (s.isActive || s.ticketCount !== 0))
    .sort((a, c) => a.position - c.position));
}
