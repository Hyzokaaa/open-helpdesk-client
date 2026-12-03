/**
 * Where a ticket opens from the list and the board: in a panel over the list, or on a page of its
 * own. The installation, each workspace and each person can choose; the closest choice wins.
 */
export const TICKET_OPEN_MODES = ["panel", "page"] as const;

export type TicketOpenMode = (typeof TICKET_OPEN_MODES)[number];

/** The ticket's own page, which uses the whole screen. */
export const DEFAULT_TICKET_OPEN_MODE: TicketOpenMode = "page";

export function isTicketOpenMode(value: unknown): value is TicketOpenMode {
  return typeof value === "string" && (TICKET_OPEN_MODES as readonly string[]).includes(value);
}

/**
 * Where tickets open for someone: their own choice, else their workspace's, else the
 * installation's, else its own page. A value this version does not know counts as no choice.
 */
export function effectiveTicketOpenMode(person: unknown, workspace: unknown, installation: unknown): TicketOpenMode {
  for (const choice of [person, workspace, installation]) if (isTicketOpenMode(choice)) return choice;
  return DEFAULT_TICKET_OPEN_MODE;
}
