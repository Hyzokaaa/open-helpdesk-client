import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ActionMenu, { ActionMenuItem } from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import useTranslation from "@modules/app/i18n/useTranslation";
import { invalidateTicketStatuses } from "../hooks/useTicketStatuses";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import {
  TicketStatusDto,
  deactivateTicketStatus,
  deleteTicketStatus,
  listTicketStatuses,
  reorderTicketStatuses,
  setTicketStatusActive,
  updateTicketStatus,
} from "../services/ticket-status.service";
import {
  MAX_TICKET_STATUSES,
  deactivateBlocker,
  deleteBlocker,
  groupByBehaviour,
  moveWithinBehaviour,
  statusColorHex,
  ticketStatusLabel,
} from "../domain/ticket-statuses";
import { TICKET_STATUS_ERRORS } from "../domain/ticket-status-errors";
import TicketStatusFormSheet from "./TicketStatusFormSheet";
import TicketStatusDeleteModal from "./TicketStatusDeleteModal";
import TicketStatusDeactivateModal from "./TicketStatusDeactivateModal";

interface Props {
  slug: string;
}

/**
 * The workspace's ticket statuses, under what happens to a ticket in each. Each can be renamed,
 * recoloured, made the default of its behaviour, deactivated or deleted, and moved up or down
 * among those of its behaviour. The ones the workspace started with are never deleted.
 */
export default function TicketStatusSettings({ slug }: Props) {
  const { t, lang } = useTranslation();
  const tr = t as (key: string) => string;
  const [statuses, setStatuses] = useState<TicketStatusDto[] | null>(null);
  const [sheet, setSheet] = useState<{ status: TicketStatusDto | null } | null>(null);
  const [deleting, setDeleting] = useState<TicketStatusDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState<TicketStatusDto | null>(null);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => listTicketStatuses(slug)
    .then((list) => {
      setStatuses(list);
      // Every other screen shows them as they are now
      invalidateTicketStatuses(slug);
    })
    .catch(() => toast.error(t("ticketStatuses.loadError")));

  useEffect(() => { load(); }, [slug]);

  /** A refusal in the reader's language; true when the server said why. */
  const explain = (err: unknown): boolean => {
    const e = err as HttpResponseError;
    const known = e?.code ? TICKET_STATUS_ERRORS[e.code] : undefined;
    if (known) toast.error(t(known.key));
    else if (!e?.handled) toast.error(t("ticketStatuses.saveError"));
    return !!known;
  };

  /** One change at a time: the controls that start another wait until it ends. */
  const run = async (action: () => Promise<unknown>, success?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
    } catch (err) {
      explain(err);
    } finally {
      setBusy(false);
      load();
    }
  };

  if (!statuses) return <div className="flex justify-center py-8"><Spinner /></div>;

  const move = (status: TicketStatusDto, direction: -1 | 1) => {
    const ids = moveWithinBehaviour(statuses, status.id, direction);
    if (ids) run(() => reorderTicketStatuses(slug, ids));
  };

  const confirmDelete = async (moveTo?: string) => {
    if (!deleting || busy) return;
    setDeleteError(null);
    setBusy(true);
    try {
      const { moved } = await deleteTicketStatus(slug, deleting.id, moveTo);
      toast.success(moved === 0 ? t("ticketStatuses.deleted") : moved === 1 ? t("ticketStatuses.deletedMovedOne") : t("ticketStatuses.deletedMoved").replace("{count}", String(moved)));
      setDeleting(null);
      load();
    } catch (err) {
      const e = err as HttpResponseError;
      const known = e?.code ? TICKET_STATUS_ERRORS[e.code] : undefined;
      if (known) setDeleteError(t(known.key));
      else if (!e?.handled) setDeleteError(t("ticketStatuses.saveError"));
      // A ticket may have taken it meanwhile: show how many move now
      load();
    } finally {
      setBusy(false);
    }
  };

  const confirmDeactivate = async (moveTo?: string) => {
    if (!deactivating || busy) return;
    setDeactivateError(null);
    setBusy(true);
    try {
      const { moved } = await deactivateTicketStatus(slug, deactivating.id, moveTo);
      toast.success(moved === 0 ? t("ticketStatuses.deactivated") : moved === 1 ? t("ticketStatuses.deactivatedMovedOne") : t("ticketStatuses.deactivatedMoved").replace("{count}", String(moved)));
      setDeactivating(null);
      load();
    } catch (err) {
      const e = err as HttpResponseError;
      const known = e?.code ? TICKET_STATUS_ERRORS[e.code] : undefined;
      if (known) setDeactivateError(t(known.key));
      else if (!e?.handled) setDeactivateError(t("ticketStatuses.saveError"));
      load();
    } finally {
      setBusy(false);
    }
  };

  /** What can be done with a status; what cannot is shown too, with the reason under it. */
  const actions = (status: TicketStatusDto): ActionMenuItem[] => {
    const items: ActionMenuItem[] = [{ label: t("common.edit"), onClick: () => setSheet({ status }) }];
    if (!status.isDefault) {
      items.push({
        label: t("ticketStatuses.makeDefault"),
        disabled: !status.isActive,
        hint: status.isActive ? undefined : t("ticketStatuses.hint.defaultInactive"),
        onClick: () => run(() => updateTicketStatus(slug, status.id, { isDefault: true }), t("ticketStatuses.saved")),
      });
    }
    if (status.isActive) {
      const blocker = deactivateBlocker(statuses, status);
      items.push({
        label: t("ticketStatuses.deactivate"),
        disabled: !!blocker,
        hint: blocker ? tr(blocker) : undefined,
        // One with tickets asks whether they keep it or move; one without goes at once
        onClick: () => {
          if (status.ticketCount) {
            setDeactivateError(null);
            setDeactivating(status);
          } else {
            run(() => deactivateTicketStatus(slug, status.id), t("ticketStatuses.deactivated"));
          }
        },
      });
    } else {
      items.push({ label: t("ticketStatuses.activate"), onClick: () => run(() => setTicketStatusActive(slug, status.id, true), t("ticketStatuses.activated")) });
    }
    const blocker = deleteBlocker(status);
    items.push({
      label: t("common.delete"),
      danger: true,
      disabled: !!blocker,
      hint: blocker ? tr(blocker) : undefined,
      onClick: () => {
        setDeleteError(null);
        setDeleting(status);
      },
    });
    return items;
  };

  const full = statuses.length >= MAX_TICKET_STATUSES;

  return (
    <div>
      <p className="text-xs text-muted mb-4">{t("ticketStatuses.intro")}</p>

      <div data-setting="new-ticket-status" className="flex items-center justify-between gap-3 mb-4">
        <p className="text-xs text-muted">
          {full ? t("ticketStatuses.error.limitReached") : t("ticketStatuses.count").replace("{count}", String(statuses.length)).replace("{max}", String(MAX_TICKET_STATUSES))}
        </p>
        <Button size="sm" disabled={full || busy} onClick={() => setSheet({ status: null })}>{t("ticketStatuses.new")}</Button>
      </div>

      <div data-setting="ticket-status-list" className="flex flex-col gap-5">
        {groupByBehaviour(statuses).map((group) => (
          <section key={group.behaviour} aria-labelledby={`ticket-status-group-${group.behaviour}`}>
            <h3 id={`ticket-status-group-${group.behaviour}`} className="text-sm font-body-semibold text-heading">
              {tr(`ticketStatuses.behaviour.${group.behaviour}.title`)}
            </h3>
            <p className="text-xs text-muted mb-2">{tr(`ticketStatuses.behaviour.${group.behaviour}.description`)}</p>
            <ul className="bg-surface border border-border-card rounded-lg overflow-hidden">
              {group.statuses.map((status, index) => {
                const label = ticketStatusLabel(status, tr, lang);
                return (
                  <li key={status.id} className="flex items-center gap-3 px-3 py-2.5 border-b border-border-row last:border-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: statusColorHex(status.color) }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={status.isActive ? "text-sm font-body-medium text-heading break-words" : "text-sm font-body-medium text-muted break-words"}>{label}</span>
                        {status.isDefault && (
                          <span title={t("ticketStatuses.defaultHint")}><StatusBadge label={t("ticketStatuses.default")} color="primary" size="xs" /></span>
                        )}
                        {!status.isActive && (
                          <span title={t("ticketStatuses.inactiveHint")}><StatusBadge label={t("ticketStatuses.inactive")} color="gray" size="xs" /></span>
                        )}
                        {status.isSystem && (
                          <span className="text-exs text-muted" title={t("ticketStatuses.systemHint")}>{t("ticketStatuses.system")}</span>
                        )}
                      </div>
                      {status.ticketCount !== undefined && (
                        <p className="text-exs text-muted">
                          {t(status.ticketCount === 1 ? "ticketStatuses.ticketCountOne" : "ticketStatuses.ticketCount").replace("{count}", String(status.ticketCount))}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <ReorderButton direction="up" label={t("ticketStatuses.moveUp").replace("{name}", label)} disabled={busy || index === 0} onClick={() => move(status, -1)} />
                      <ReorderButton direction="down" label={t("ticketStatuses.moveDown").replace("{name}", label)} disabled={busy || index === group.statuses.length - 1} onClick={() => move(status, 1)} />
                      <ActionMenu label={t("common.moreActions")} items={actions(status)} disabled={busy} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {sheet && (
        <TicketStatusFormSheet
          slug={slug}
          status={sheet.status}
          statuses={statuses}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); load(); }}
        />
      )}

      {deleting && (
        <TicketStatusDeleteModal
          // Counted again on each load: a ticket that took it meanwhile shows up here
          status={statuses.find((s) => s.id === deleting.id) ?? deleting}
          statuses={statuses}
          error={deleteError}
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}

      {deactivating && (
        <TicketStatusDeactivateModal
          // Counted again on each load, like the deletion
          status={statuses.find((s) => s.id === deactivating.id) ?? deactivating}
          statuses={statuses}
          error={deactivateError}
          busy={busy}
          onConfirm={confirmDeactivate}
          onCancel={() => setDeactivating(null)}
        />
      )}
    </div>
  );
}

function ReorderButton({ direction, label, disabled, onClick }: { direction: "up" | "down"; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="p-1 rounded text-muted hover:text-heading hover:bg-surface-hover disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
    >
      <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4" aria-hidden>
        {direction === "up"
          ? <path fillRule="evenodd" d="M14.77 12.79a.75.75 0 01-1.06-.02L10 8.832 6.29 12.77a.75.75 0 11-1.08-1.04l4.25-4.5a.75.75 0 011.08 0l4.25 4.5a.75.75 0 01-.02 1.06z" clipRule="evenodd" />
          : <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />}
      </svg>
    </button>
  );
}
