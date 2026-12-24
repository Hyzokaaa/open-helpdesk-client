import useTranslation from "@modules/app/i18n/useTranslation";
import { TEAM_NOTICE_EVENTS, TEAM_NOTICE_WAYS, keepingNoticeEvents, withoutNoticeEvents } from "@modules/shared/domain/notice-choice";
import { customerNoticesOriginText } from "@modules/shared/domain/customer-notices";
import { teamChoiceOf, type TeamNotices } from "@modules/shared/domain/team-notices";
import useHiddenNotices from "@modules/workspace/hooks/useHiddenNotices";
import { setTicketTeamNotices } from "../services/ticket.service";
import TicketNoticesPopover from "./TicketNoticesPopover";

interface Props {
  workspaceSlug: string;
  ticketId: string;
  notices: TeamNotices;
  /** Whoever may edit the ticket may change them; the rest of the team only reads them */
  canEdit: boolean;
  onChanged: (notices: TeamNotices) => void;
}

/** The ticket's "Agent notices": what its agents are told of, and by which ways. A rule's "Notify" is always told. */
export default function TicketTeamNotices({ workspaceSlug, ticketId, notices, canEdit, onChanged }: Props) {
  const { t } = useTranslation();
  // No target is missed without SLA: it is not offered, and what the ticket has about it is kept
  const hidden = useHiddenNotices(workspaceSlug).team;
  const saved = teamChoiceOf(notices);
  return (
    <TicketNoticesPopover
      marker="team-notices"
      name={t("ticketDetail.teamNotices.label")}
      title={t("ticketDetail.teamNotices.title")}
      value={withoutNoticeEvents(saved, hidden, TEAM_NOTICE_EVENTS)}
      events={TEAM_NOTICE_EVENTS.filter((key) => !hidden.includes(key)).map((key) => ({ key, label: t(`noticeChoice.teamEvent.${key}` as any) }))}
      ways={TEAM_NOTICE_WAYS.map((key) => ({ key, label: t(`noticeChoice.way.${key}` as any) }))}
      origin={customerNoticesOriginText(notices.setBy, t)}
      canEdit={canEdit}
      onSave={async (edited) => {
        const choice = keepingNoticeEvents(saved, edited, hidden, TEAM_NOTICE_EVENTS);
        const result = await setTicketTeamNotices(workspaceSlug, ticketId, choice.muted, choice.mutedChannels);
        onChanged(result && result.teamNotices ? result.teamNotices : { ...choice });
      }}
      icon={(
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      )}
    />
  );
}
