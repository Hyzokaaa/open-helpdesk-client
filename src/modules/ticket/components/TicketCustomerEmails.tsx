import useTranslation from "@modules/app/i18n/useTranslation";
import { CUSTOMER_NOTICE_KINDS, customerChoiceOf, customerNoticesOriginText, type CustomerNotices } from "@modules/shared/domain/customer-notices";
import { CUSTOMER_NOTICE_WAYS, keepingNoticeEvents, withoutNoticeEvents } from "@modules/shared/domain/notice-choice";
import useHiddenNotices from "@modules/workspace/hooks/useHiddenNotices";
import { setTicketCustomerNotices } from "../services/ticket.service";
import TicketNoticesPopover from "./TicketNoticesPopover";

interface Props {
  workspaceSlug: string;
  ticketId: string;
  notices: CustomerNotices | undefined;
  /** Whoever may edit the ticket (closed ones with their own permission) may change them; the rest of the team sees them */
  canEdit: boolean;
  /** Saved: the new value, as the server returned it or as it was sent */
  onChanged: (notices: CustomerNotices) => void;
}

/** The ticket's "Customer notices": what its customers are told of, and by which ways. */
export default function TicketCustomerEmails({ workspaceSlug, ticketId, notices, canEdit, onChanged }: Props) {
  const { t } = useTranslation();
  // No survey is sent without them: it is not offered, and what the ticket has about it is kept
  const hidden = useHiddenNotices(workspaceSlug).customer;
  const saved = customerChoiceOf(notices);
  return (
    <TicketNoticesPopover
      marker="customer-emails"
      name={t("ticketDetail.customerEmails.label")}
      title={t("ticketDetail.customerEmails.title")}
      value={withoutNoticeEvents(saved, hidden, CUSTOMER_NOTICE_KINDS)}
      events={CUSTOMER_NOTICE_KINDS.filter((key) => !hidden.includes(key)).map((key) => ({ key, label: t(`customerNotices.kind.${key}` as any) }))}
      ways={CUSTOMER_NOTICE_WAYS.map((key) => ({ key, label: t(`noticeChoice.way.${key}` as any), ...(key === "inApp" && { hint: t("noticeChoice.way.inApp.customerHint") }) }))}
      origin={customerNoticesOriginText(notices?.setBy, t)}
      canEdit={canEdit}
      onSave={async (edited) => {
        const choice = keepingNoticeEvents(saved, edited, hidden, CUSTOMER_NOTICE_KINDS);
        const result = await setTicketCustomerNotices(workspaceSlug, ticketId, choice.muted, choice.mutedChannels);
        onChanged(result && result.customerNotices ? result.customerNotices : { ...choice });
      }}
      icon={(
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" />
        </svg>
      )}
    />
  );
}
