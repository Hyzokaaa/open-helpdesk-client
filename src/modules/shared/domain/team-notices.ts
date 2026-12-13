import type { NoticeChoice, TeamNoticeEvent, TeamNoticeWay } from "./notice-choice";

/** Who set a ticket's agent notices (ISO instant). */
export interface TeamNoticesSetBy {
  by: "rule" | "agent" | "import";
  label?: string;
  id?: string;
  at: string;
}

/**
 * What the agents are not told of a ticket (set by an email rule, changeable on the ticket): the
 * events and the ways that are off. Only the team gets it.
 */
export interface TeamNotices extends NoticeChoice<TeamNoticeEvent, TeamNoticeWay> {
  setBy?: TeamNoticesSetBy | null;
}

/** What a server answered, as a choice the editor takes; one that says nothing has everything on. */
export function teamChoiceOf(notices: TeamNotices | null | undefined): NoticeChoice<TeamNoticeEvent, TeamNoticeWay> {
  return { muted: notices?.muted ?? [], mutedChannels: Array.isArray(notices?.mutedChannels) ? notices.mutedChannels : [] };
}
