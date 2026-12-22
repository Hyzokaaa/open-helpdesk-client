/** Who can be offered in the "@" popup: enough of a workspace member to rank them. */
export interface MentionCandidate {
  userId: string;
  firstName: string;
  lastName: string;
  role: string;
}

const MAX = 8;

/**
 * The people the "@" popup offers, the ticket's own first. `known` are the people the ticket page
 * already has (its own and those its comments name); `found` is what the server found for what was
 * typed, already matched there: the team, and the contacts of the ticket's organization. With nothing
 * typed yet, the people of the ticket (in the order given: assignee, requester, followers, those who
 * wrote) and then the contacts of its organization. While typing, the ticket's matches come first,
 * then its organization's contacts, then the rest of the team. A customer is offered only when they
 * are on the ticket or in its organization: a mention makes them a follower, so one from elsewhere
 * would be let into a conversation not theirs. A ticket with nobody else on it offers the team, so
 * the popup is never empty for no reason.
 */
export function mentionCandidates<T extends MentionCandidate>(known: readonly T[], found: readonly T[], ticketUserIds: string[], query: string): T[] {
  const staff = found.filter((m) => m.role !== "user");
  // Only the lookup of a ticket with an organization brings contacts: those of that organization
  const colleagues = found.filter((m) => m.role === "user");
  const onTicket = new Map(ticketUserIds.map((id, i) => [id, i]));
  const allowed = known.filter((m) => m.role !== "user" || onTicket.has(m.userId));
  const ticketPeople = allowed
    .filter((m) => onTicket.has(m.userId))
    .sort((a, b) => onTicket.get(a.userId)! - onTicket.get(b.userId)!);

  const q = query.trim().toLowerCase();
  const matches = (m: T) => !q || `${m.firstName} ${m.lastName}`.toLowerCase().includes(q);
  const fromTicket = ticketPeople.filter(matches);
  if (!q && fromTicket.length + colleagues.length > 0) {
    const offered = [...fromTicket];
    for (const m of colleagues) if (!offered.some((o) => o.userId === m.userId)) offered.push(m);
    return offered.slice(0, MAX);
  }
  const rest = [
    ...colleagues,
    ...allowed.filter((m) => !onTicket.has(m.userId) && matches(m)),
    ...staff,
  ];
  const offered = [...fromTicket];
  for (const m of rest) if (!offered.some((o) => o.userId === m.userId)) offered.push(m);
  return offered.slice(0, MAX);
}

/** The ticket's people for the popup, most involved first, each once and without the one writing. */
export function ticketMentionIds(props: {
  /** The agents it is assigned to directly, first in the list. */
  assigneeIds: string[];
  reporterId: string | null | undefined;
  followerIds: string[];
  /** Comment authors, oldest first: the latest ones rank higher. */
  commentAuthorIds: string[];
  selfId: string | undefined;
}): string[] {
  const ordered = [...props.assigneeIds, props.reporterId, ...props.followerIds, ...[...props.commentAuthorIds].reverse()];
  const ids: string[] = [];
  for (const id of ordered) if (id && id !== props.selfId && !ids.includes(id)) ids.push(id);
  return ids;
}
