import { useState } from "react";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUser from "../hooks/useUser";
import { updateTicketOpenMode } from "../services/auth.service";
import TicketOpenModePicker from "@modules/ticket/components/TicketOpenModePicker";
import { isTicketOpenMode, type TicketOpenMode } from "@modules/ticket/domain/ticket-open-mode";

/** My account → Tickets: where tickets open for this person, over each workspace's choice. */
export default function TicketPreferencesSection() {
  const { t } = useTranslation();
  const { user, setUser } = useUser();
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  const own = isTicketOpenMode(user.ticketOpenMode) ? user.ticketOpenMode : null;

  // Shown at once; put back if the server refuses it
  const change = async (mode: TicketOpenMode | null) => {
    if (mode === own) return;
    setUser({ ...user, ticketOpenMode: mode });
    setSaving(true);
    try {
      await updateTicketOpenMode(mode);
      toast.success(t("ticketOpenMode.saved"));
    } catch (err: any) {
      setUser({ ...user, ticketOpenMode: own });
      if (!err?.handled) toast.error(t("ticketOpenMode.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full">
      <Card className="p-5">
        <p className="text-sm font-body-semibold text-heading mb-4">{t("ticketOpenMode.accountPage")}</p>
        <div data-setting="account-ticket-open-mode">
          <h3 className="text-sm font-body-semibold text-heading mb-1">{t("ticketOpenMode.title")}</h3>
          <p className="text-exs text-muted mb-3">{t("ticketOpenMode.personHint")}</p>
          <TicketOpenModePicker
            value={own}
            inherited={{ label: t("ticketOpenMode.eachWorkspace"), hint: t("ticketOpenMode.eachWorkspaceHint") }}
            disabled={saving}
            onChange={change}
          />
        </div>
      </Card>
    </div>
  );
}
