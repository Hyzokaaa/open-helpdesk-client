import StatusBadge, { type StatusBadgeColor } from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import useTranslation from "@modules/app/i18n/useTranslation";
import { TICKET_STATUS_COLORS, ticketStatusLabel, type ShownStatus } from "../domain/ticket-statuses";

interface Props {
  status: ShownStatus;
  size?: "sm" | "xs";
}

/** A ticket's status: the workspace's name for it (or its behaviour, translated) in its colour. */
export default function TicketStatusBadge({ status, size }: Props) {
  const { t, lang } = useTranslation();
  const tr = t as (key: string) => string;
  const color = (status.color in TICKET_STATUS_COLORS ? status.color : "gray") as StatusBadgeColor;
  return <StatusBadge label={ticketStatusLabel(status, tr, lang)} color={color} size={size} />;
}
