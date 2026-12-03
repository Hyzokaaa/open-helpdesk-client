import { useState } from "react";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { TicketStatusDto } from "../services/ticket-status.service";
import { moveTargets, statusColorHex, ticketStatusLabel } from "../domain/ticket-statuses";

interface Props {
  status: TicketStatusDto;
  statuses: TicketStatusDto[];
  error: string | null;
  /** The deactivation is running: it cannot be confirmed again. */
  busy: boolean;
  /** Without a status, the tickets keep this one. */
  onConfirm: (moveTo?: string) => void;
  onCancel: () => void;
}

/** "Keep": the tickets stay on the status deactivated. */
const KEEP = "";

/**
 * Asks what happens to the tickets of a status being deactivated: they keep it, as before, or
 * move to another active status that does the same, so no ticket changes what happens to it.
 */
export default function TicketStatusDeactivateModal({ status, statuses, error, busy, onConfirm, onCancel }: Props) {
  const { t, lang } = useTranslation();
  const tr = t as (key: string) => string;
  const count = status.ticketCount ?? 0;
  const targets = moveTargets(statuses, status);
  const [chosen, setChosen] = useState<string>(KEEP);
  // After a reload a destination may be gone (deactivated meanwhile): then they keep it, nothing moves unasked
  const choice = chosen === KEEP || targets.some((target) => target.id === chosen) ? chosen : KEEP;
  const name = ticketStatusLabel(status, tr, lang);

  const option = (value: string, label: string, color?: string) => (
    <label key={value || "keep"} className="flex items-center gap-2 text-sm text-heading cursor-pointer">
      <input
        type="radio"
        name="ticket-status-deactivate"
        className="accent-primary"
        checked={choice === value}
        onChange={() => setChosen(value)}
      />
      {color && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: statusColorHex(color) }} aria-hidden />}
      <span>{label}</span>
    </label>
  );

  return (
    <ConfirmModal
      title={t("ticketStatuses.deactivateTitle")}
      message={t(count === 1 ? "ticketStatuses.deactivateInUseOne" : "ticketStatuses.deactivateInUse").replace("{name}", name).replace("{count}", String(count))}
      confirmLabel={t("ticketStatuses.deactivate")}
      busy={busy}
      onConfirm={() => onConfirm(choice === KEEP ? undefined : choice)}
      onCancel={onCancel}
    >
      <fieldset className="mt-3">
        <legend className="text-xs font-body-semibold text-heading mb-1.5">{t("ticketStatuses.deactivateTickets")}</legend>
        <div className="flex flex-col gap-1.5">
          {option(KEEP, t("ticketStatuses.keepTickets").replace("{name}", name))}
          {targets.map((target) => option(target.id, t("ticketStatuses.moveTicketsTo").replace("{name}", ticketStatusLabel(target, tr, lang)), target.color))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 mt-3">{error}</p>}
    </ConfirmModal>
  );
}
