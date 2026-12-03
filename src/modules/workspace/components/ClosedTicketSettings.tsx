import { useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import useTranslation from "@modules/app/i18n/useTranslation";
import { setWorkspaceReopenWindow } from "../services/workspace.service";

/** The workspace's own bound, as the server checks it. */
const MAX_DAYS = 365;

interface Props {
  slug: string;
  initialDays: number;
  onSaved: (days: number) => void;
}

/**
 * Closed tickets: how many days after it is resolved the customer can bring a ticket back to work,
 * by answering it or from the portal; after that, writing to it opens a follow-up.
 */
export default function ClosedTicketSettings({ slug, initialDays, onSaved }: Props) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(initialDays);
  const [value, setValue] = useState(String(initialDays));
  const [saving, setSaving] = useState(false);

  const days = /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
  const valid = Number.isInteger(days) && days >= 0 && days <= MAX_DAYS;

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      const next = await setWorkspaceReopenWindow(slug, days);
      setSaved(next);
      setValue(String(next));
      onSaved(next);
      toast.success(t("ticketClosed.windowSaved"));
    } catch (err: any) {
      if (!err?.handled) toast.error(t("ticketClosed.windowError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-setting="reopen-window">
      <h3 className="text-sm font-body-semibold text-heading mb-1">{t("ticketClosed.windowLabel")}</h3>
      <p className="text-exs text-muted mb-3">{t("ticketClosed.windowHint")}</p>
      <div className="flex items-center gap-2">
        <div className="w-24">
          <Input value={value} onChange={setValue} size="sm" inputMode="numeric" />
        </div>
        <span className="text-sm text-muted">{t("ticketClosed.windowDays")}</span>
        <Button size="xs" color="primary" loading={saving} onClick={save} disabled={!valid || days === saved}>
          {t("settings.save")}
        </Button>
      </div>
    </div>
  );
}
