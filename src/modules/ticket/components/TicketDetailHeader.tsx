import Button from "@modules/app/modules/ui/components/Button/Button";
import ActionMenu, { ActionMenuItem } from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import { SheetCloseButton } from "@modules/app/modules/ui/components/Sheet/Sheet";
import type { TicketDetail } from "../services/ticket.service";
import type { Draft } from "../hooks/useTicketEdit";
import type { CustomerNotices } from "@modules/shared/domain/customer-notices";
import TicketCustomerEmails from "./TicketCustomerEmails";
import TicketTeamNotices from "./TicketTeamNotices";
import type { TeamNotices } from "@modules/shared/domain/team-notices";

interface TicketDetailHeaderProps {
  ticket: TicketDetail;
  draft: Draft | null;
  setDraft: React.Dispatch<React.SetStateAction<Draft | null>>;
  isEditing: boolean;
  canSwitchToEdit: boolean;
  canEditName: boolean;
  saving: boolean;
  embedded?: boolean;
  canChangeStatusAction: boolean;
  canAssignAction: boolean;
  canPickup: boolean;
  canDiscard: boolean;
  canTransfer: boolean | null;
  /** The assignee may let go of their own ticket even without ticket.assign */
  canRelease: boolean;
  canDelete: boolean;
  /** A closed ticket the viewer may take back to work, with a reason. */
  canReopen?: boolean;
  onReopen?: () => void;
  enterEdit: () => void;
  cancelEdit: () => void;
  requestSave: () => void;
  onChangeStatus: () => void;
  onAssign: () => void;
  onPickup: () => void;
  onDiscard: () => void;
  onTransfer: () => void;
  onRelease: () => void;
  onDelete: () => void;
  onClose?: () => void;
  /** In the panel: the ticket's own page, opened in place, or in a new tab with Ctrl/Cmd or the middle button. */
  fullPageHref?: string;
  onFullPage?: () => void;
  /** For the Customer emails control; without it (no workspace in the URL) the control is left out */
  workspaceSlug?: string;
  /** The control is for the team (whoever may edit tickets), never for the ticket's customers */
  showCustomerNotices: boolean;
  /** May change them here: on a closed ticket that takes the permission for closed tickets */
  canEditCustomerNotices: boolean;
  onCustomerNoticesChanged: (notices: CustomerNotices) => void;
  /** The agents' notices: shown to the team, changed under the same rule as the customer's */
  onTeamNoticesChanged: (notices: TeamNotices) => void;
  t: (key: any) => string;
}

export default function TicketDetailHeader({
  ticket, draft, setDraft,
  isEditing, canSwitchToEdit, canEditName,
  saving, embedded,
  canChangeStatusAction, canAssignAction, canPickup, canDiscard, canTransfer, canRelease, canDelete, canReopen, onReopen,
  enterEdit, cancelEdit, requestSave,
  onChangeStatus, onAssign, onPickup, onDiscard, onTransfer, onRelease, onDelete, onClose, fullPageHref, onFullPage,
  workspaceSlug, showCustomerNotices, canEditCustomerNotices, onCustomerNoticesChanged, onTeamNoticesChanged,
  t,
}: TicketDetailHeaderProps) {
  // Mirrors the ticket list action menu: operations with side effects beyond the record
  // live here, not as form fields.
  const menuItems: ActionMenuItem[] = [
    ...(canChangeStatusAction ? [{ label: t("tickets.changeStatus"), onClick: onChangeStatus }] : []),
    ...(canAssignAction ? [{ label: t("tickets.assign"), onClick: onAssign }] : []),
    ...(canPickup ? [{ label: t("tickets.pickup"), onClick: onPickup }] : []),
    ...(canDiscard ? [{ label: t("tickets.discard"), onClick: onDiscard, danger: true }] : []),
    ...(canTransfer ? [{ label: t("tickets.transfer"), onClick: onTransfer }] : []),
    ...(canRelease ? [{ label: t("ticketDetail.release"), onClick: onRelease }] : []),
    ...(canDelete ? [{ label: t("ticketDetail.deleteTicket"), onClick: onDelete, danger: true }] : []),
  ];

  return (
    <div
      className={`sticky top-0 z-10 has-[[data-header-popover][data-open]]:z-30 flex items-center gap-3 mb-2 ${
        embedded ? "-mx-6 -mt-4 px-6 py-3 bg-surface" : "py-3 bg-page"
      }`}
    >
      <div className="min-w-0 flex-1">
        {isEditing && draft && canEditName ? (
          // The reference stays as it was, and the name is edited in place at the same size, so nothing jumps
          <div className="flex items-baseline gap-1 text-xl sm:text-2xl font-body-bold">
            <span className="text-subtle font-body-medium shrink-0">{ticket.ticketNumber}</span>
            <input
              value={draft.name}
              onChange={(e) => setDraft((d) => d ? { ...d, name: e.target.value } : d)}
              aria-label={t("ticketDetail.name")}
              autoFocus
              className="flex-1 min-w-0 bg-transparent text-heading border-0 border-b-2 border-dashed border-primary/40 focus:border-solid focus:border-primary outline-none px-0.5 py-0"
            />
          </div>
        ) : (
          <>
          <h2 className="text-xl sm:text-2xl font-body-bold text-heading break-words">
            <span className="text-subtle font-body-medium mr-1">{ticket.ticketNumber}</span> {ticket.name}
            {!!ticket.reopenCount && (
              <span
                title={t("reopen.badgeTitle").replace("{count}", String(ticket.reopenCount))}
                className="ml-2 align-middle inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-body-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
              >
                <span aria-hidden="true">↺</span>{t("reopen.badge").replace("{count}", String(ticket.reopenCount))}
              </span>
            )}
          </h2>
          {/* Below the title, not in it: the title is cut to one line and took the badge with it.
              Only the team sees it; the ticket's customers never do, whatever is off */}
          {workspaceSlug && showCustomerNotices && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <TicketCustomerEmails
                workspaceSlug={workspaceSlug}
                ticketId={ticket.id}
                notices={ticket.customerNotices}
                canEdit={canEditCustomerNotices}
                onChanged={onCustomerNoticesChanged}
              />
              {ticket.teamNotices && (
                <TicketTeamNotices
                  workspaceSlug={workspaceSlug}
                  ticketId={ticket.id}
                  notices={ticket.teamNotices}
                  canEdit={canEditCustomerNotices}
                  onChanged={onTeamNoticesChanged}
                />
              )}
            </div>
          )}
          </>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isEditing ? (
          <>
            <Button size="xs" color="light" onClick={cancelEdit}>{t("ticketDetail.cancel")}</Button>
            <Button size="xs" color="primary" onClick={requestSave} loading={saving}>{t("ticketDetail.save")}</Button>
          </>
        ) : canSwitchToEdit ? (
          <Button size="xs" onClick={enterEdit}>{t("ticketDetail.edit")}</Button>
        ) : null}

        {/* In sight, not in the menu: serious, though not destructive like Delete */}
        {!isEditing && canReopen && onReopen && (
          <button
            type="button"
            onClick={onReopen}
            className="px-2.5 py-1 rounded-md text-xs font-body-semibold border border-amber-600 text-amber-800 hover:bg-amber-50 cursor-pointer dark:text-amber-300 dark:hover:bg-amber-950/40"
          >
            ↺ {t("reopen.action")}
          </button>
        )}

        {!isEditing && <ActionMenu label={t("common.moreActions")} items={menuItems} />}

        {embedded && (fullPageHref || onClose) && (
          <div className="ml-2 flex items-center gap-1">
            {fullPageHref && onFullPage && (
              <a
                href={fullPageHref}
                onClick={(e) => {
                  // A plain click stays in this tab; Ctrl/Cmd, Shift or the middle button do what a link does
                  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  onFullPage();
                }}
                aria-label={t("ticketOpenMode.maximize")}
                title={t("ticketOpenMode.maximize")}
                className="shrink-0 text-subtle hover:text-secondary-text w-8 h-8 flex items-center justify-center rounded-full bg-surface hover:bg-surface-hover transition-colors focus-visible:outline-2 focus-visible:outline-primary"
              >
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" />
                </svg>
              </a>
            )}
            {onClose && <SheetCloseButton label={t("common.close")} onClick={onClose} />}
          </div>
        )}
      </div>
    </div>
  );
}
