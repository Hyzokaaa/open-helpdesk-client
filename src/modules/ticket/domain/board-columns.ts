import type { TicketStatusDto } from "@modules/ticket-status/services/ticket-status.service";
import { BEHAVIOUR_ORDER } from "@modules/ticket-status/domain/ticket-statuses";

/** The behaviours the board shows; discarded tickets stay off it. */
export const BOARD_BEHAVIOURS = ["open", "pending", "in-progress", "waiting", "resolved"];

/** The board's cards, by the workspace status of their column. */
export type BoardColumns = Record<string, BoardTicket[]>;

interface BoardTicket {
  id: string;
  status: string;
  statusId: string;
}

/**
 * One column per workspace status of the board's behaviours, in behaviour order and by position
 * within each. A deactivated status gets a column only while a card is in it.
 */
export function boardStatusesOf(statuses: TicketStatusDto[], tickets: BoardTicket[]): TicketStatusDto[] {
  const used = new Set(tickets.map((t) => t.statusId));
  return BEHAVIOUR_ORDER
    .filter((b) => BOARD_BEHAVIOURS.includes(b))
    .flatMap((b) => statuses
      .filter((s) => s.behaviour === b && (s.isActive || used.has(s.id)))
      .sort((a, c) => a.position - c.position));
}

/**
 * The cards under their status. One whose status has no column (the statuses not loaded yet, or
 * one this person cannot see) goes under the default status of its behaviour, so none is lost.
 */
export function groupIntoColumns<T extends BoardTicket>(tickets: T[], columns: TicketStatusDto[]): Record<string, T[]> {
  const grouped: Record<string, T[]> = Object.fromEntries(columns.map((c) => [c.id, [] as T[]]));
  for (const ticket of tickets) {
    const column = grouped[ticket.statusId]
      ? ticket.statusId
      : (columns.find((c) => c.behaviour === ticket.status && c.isDefault) ?? columns.find((c) => c.behaviour === ticket.status))?.id;
    if (column) grouped[column].push(ticket);
  }
  return grouped;
}

/**
 * Whether a card can be dropped on a column: never on a deactivated status, and back in the queue
 * only for who may send tickets there (or a card that already was in it).
 */
export function canDropOn(column: TicketStatusDto | undefined, fromBehaviour: string | null, canMoveToOpen: boolean): boolean {
  if (!column || !column.isActive) return false;
  return column.behaviour !== "open" || fromBehaviour === "open" || canMoveToOpen;
}
