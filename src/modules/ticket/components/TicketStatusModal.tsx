import useTranslation from "@modules/app/i18n/useTranslation";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import type { TicketStatusDto } from "@modules/ticket-status/services/ticket-status.service";
import { statusColorHex, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import { assignmentAfterStatus } from "../domain/ticket-assignment-rule";

interface Props {
  /** Shown under the title: a ticket name, or a count for bulk changes. */
  subtitle: string;
  /** The workspace status chosen (its id). */
  selected: string;
  /** The status the ticket is in, when there is one ticket. */
  currentId?: string;
  /** The workspace statuses to offer, in order (see statusesFor). */
  statuses: TicketStatusDto[];
  /** Heading; "Change status" by default. */
  title?: string;
  /** A closed ticket goes back to work only by reopening it, with a reason: offered here. */
  onReopen?: () => void;
  /** The ticket's assignee, to say what the chosen status does to it; left out, nothing is said. */
  assigneeId?: string | null;
  onSelect: (statusId: string) => void;
  onConfirm: () => void;
  onClose: () => void;
  t: (key: any) => string;
  tEnum: (prefix: string, value: string) => string;
}

export default function TicketStatusModal({
  subtitle, selected, currentId, statuses, title, onReopen, assigneeId, onSelect, onConfirm, onClose, t, tEnum,
}: Props) {
  const { lang } = useTranslation();
  const chosen = statuses.find((s) => s.id === selected);
  const current = statuses.find((s) => s.id === currentId);
  // Only the behaviour moves the assignee: between two statuses of one behaviour nothing is said
  const assignment = assigneeId !== undefined && chosen && chosen.behaviour !== current?.behaviour
    ? assignmentAfterStatus(chosen.behaviour, assigneeId)
    : null;
  return (
    <Sheet closeLabel={t("common.close")} size="sm" onClose={onClose}>
      <h3 className="text-base font-body-bold text-heading mb-1">{title ?? t("tickets.changeStatus")}</h3>
      <p className="text-sm text-muted mb-4">{subtitle}</p>
      <div className="flex flex-col gap-1.5 mb-6">
        {statuses.map((s) => (
          <button
            key={s.id}
            onClick={() => onSelect(s.id)}
            className={`w-full text-left px-3 py-2 rounded-lg text-sm font-body-medium transition-colors cursor-pointer flex items-center gap-2 ${
              selected === s.id
                ? "bg-surface-active text-primary border border-primary/30"
                : "text-secondary-text hover:bg-surface-hover border border-transparent"
            }`}
          >
            <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: statusColorHex(s.color) }} />
            <span className="min-w-0 break-words">
              {ticketStatusLabel(s, t, lang)}
              {/* A status not called as its behaviour says what it does */}
              {ticketStatusLabel(s, t, lang) !== tEnum("status", s.behaviour) && <span className="text-muted font-body"> · {tEnum("status", s.behaviour)}</span>}
              {s.id === currentId && <span className="text-muted font-body"> ({t("tickets.currentStatus")})</span>}
            </span>
          </button>
        ))}
        {onReopen && (
          <button
            type="button"
            onClick={onReopen}
            className="w-full text-left px-3 py-2 rounded-lg text-sm font-body-medium border border-dashed border-amber-600 text-amber-800 hover:bg-amber-50 cursor-pointer dark:text-amber-300 dark:hover:bg-amber-950/40"
          >
            ↺ {t("reopen.actionEllipsis")} <span className="text-xs font-body text-muted">· {t("reopen.asksReason")}</span>
          </button>
        )}
      </div>
      {/* Status and assignee go together: said before it happens, not found out afterwards */}
      {assignment && (
        <p role="status" className="text-xs text-muted -mt-3 mb-5">
          {assignment === "takes" ? t("tickets.statusTakes") : t("tickets.statusLetsGo")}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" color="light" onClick={onClose}>{t("ticketDetail.cancel")}</Button>
        <Button
          size="sm"
          color="primary"
          disabled={!chosen || selected === currentId}
          onClick={onConfirm}
        >
          {t("ticketDetail.confirmSave")}
        </Button>
      </div>
    </Sheet>
  );
}
