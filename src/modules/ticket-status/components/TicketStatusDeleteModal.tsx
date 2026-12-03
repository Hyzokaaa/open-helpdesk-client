import { useState } from "react";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { TicketStatusDto } from "../services/ticket-status.service";
import { moveTargets, statusColorHex, ticketStatusLabel } from "../domain/ticket-statuses";

interface Props {
  status: TicketStatusDto;
  statuses: TicketStatusDto[];
  error: string | null;
  /** The deletion is running: it cannot be confirmed again. */
  busy: boolean;
  onConfirm: (moveTo?: string) => void;
  onCancel: () => void;
}

/**
 * Asks before deleting a status. One in use asks also where its tickets go: only to another
 * active status that does the same, so no ticket changes what happens to it.
 */
export default function TicketStatusDeleteModal({ status, statuses, error, busy, onConfirm, onCancel }: Props) {
  const { t, lang } = useTranslation();
  const tr = t as (key: string) => string;
  const count = status.ticketCount ?? 0;
  const targets = moveTargets(statuses, status);
  const [chosen, setMoveTo] = useState<string | null>(targets[0]?.id ?? null);
  // After a reload a destination may be gone (deactivated meanwhile): the first one left is offered
  const moveTo = targets.some((target) => target.id === chosen) ? chosen : targets[0]?.id ?? null;
  const name = ticketStatusLabel(status, tr, lang);

  const message = count === 0
    ? t("ticketStatuses.deleteUnused").replace("{name}", name)
    : t(count === 1 ? "ticketStatuses.deleteInUseOne" : "ticketStatuses.deleteInUse").replace("{name}", name).replace("{count}", String(count));

  return (
    <ConfirmModal
      title={t("ticketStatuses.deleteTitle")}
      message={message}
      confirmLabel={t("common.delete")}
      danger
      busy={busy}
      onConfirm={() => { if (count === 0) onConfirm(); else if (moveTo) onConfirm(moveTo); }}
      onCancel={onCancel}
    >
      {count > 0 && (
        <fieldset className="mt-3">
          <legend className="text-xs font-body-semibold text-heading mb-1.5">{t("ticketStatuses.moveTo")}</legend>
          <div className="flex flex-col gap-1.5">
            {targets.map((target) => (
              <label key={target.id} className="flex items-center gap-2 text-sm text-heading cursor-pointer">
                <input
                  type="radio"
                  name="ticket-status-move-to"
                  className="accent-primary"
                  checked={moveTo === target.id}
                  onChange={() => setMoveTo(target.id)}
                />
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: statusColorHex(target.color) }} aria-hidden />
                <span>{ticketStatusLabel(target, tr, lang)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 mt-3">{error}</p>}
    </ConfirmModal>
  );
}
