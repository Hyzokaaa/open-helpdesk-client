import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import useTranslation from "@modules/app/i18n/useTranslation";
import useConfig from "@modules/app/hooks/useConfig";
import TicketOpenModePicker from "@modules/ticket/components/TicketOpenModePicker";
import { DEFAULT_TICKET_OPEN_MODE, isTicketOpenMode, type TicketOpenMode } from "@modules/ticket/domain/ticket-open-mode";
import { getSystemTicketOpenMode, updateSystemTicketOpenMode } from "../services/system-interface.service";

/**
 * Where tickets open in the installation: every workspace that keeps this choice follows it, and
 * each person can still pick their own in My account → Tickets.
 */
export default function SystemTicketSettings() {
  const { t } = useTranslation();
  const { setInstallationTicketOpenMode } = useConfig();
  const [mode, setMode] = useState<TicketOpenMode | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSystemTicketOpenMode()
      .then((saved) => setMode(isTicketOpenMode(saved) ? saved : DEFAULT_TICKET_OPEN_MODE))
      .catch(() => toast.error(t("ticketOpenMode.loadError")));
  }, []);

  if (mode === undefined) return null;

  // Shown at once; put back if the server refuses it
  const change = async (next: TicketOpenMode | null) => {
    if (!next || next === mode) return;
    const previous = mode;
    setMode(next);
    setSaving(true);
    try {
      const saved = await updateSystemTicketOpenMode(next);
      const confirmed = isTicketOpenMode(saved) ? saved : next;
      setMode(confirmed);
      setInstallationTicketOpenMode(confirmed);
      toast.success(t("ticketOpenMode.saved"));
    } catch (err: any) {
      setMode(previous);
      if (!err?.handled) toast.error(t("ticketOpenMode.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-setting="system-ticket-open-mode">
      <h3 className="text-sm font-body-semibold text-heading mb-1">{t("ticketOpenMode.title")}</h3>
      <p className="text-exs text-muted mb-3">{t("ticketOpenMode.installationHint")}</p>
      <TicketOpenModePicker value={mode} disabled={saving} onChange={change} />
    </div>
  );
}
