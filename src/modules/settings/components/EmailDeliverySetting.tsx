import { useEffect, useId, useState } from "react";
import { toast } from "react-toastify";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import useTranslation from "@modules/app/i18n/useTranslation";
import { getEmailDelivery, updateEmailDelivery } from "../services/system-email.service";

/**
 * Whether every email of the installation first leaves out recipients whose domain cannot receive
 * email. It applies to all senders (the installation's, each workspace's and each mailbox's), so it
 * lives with the installation's email, apart from its server: removing the server keeps it.
 */
export default function EmailDeliverySetting() {
  const { t } = useTranslation();
  const id = useId();
  const [checkRecipientDomain, setCheckRecipientDomain] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getEmailDelivery()
      .then((settings) => setCheckRecipientDomain(settings.checkRecipientDomain))
      .catch(() => setCheckRecipientDomain(null));
  }, []);

  const change = async (value: boolean) => {
    setSaving(true);
    try {
      const saved = await updateEmailDelivery({ checkRecipientDomain: value });
      setCheckRecipientDomain(saved.checkRecipientDomain);
      toast.success(t("emailDelivery.saved"));
    } catch {
      toast.error(t("emailDelivery.saveError"));
    } finally {
      setSaving(false);
    }
  };

  if (checkRecipientDomain === null) return null;

  return (
    <div data-setting="system-email-delivery" className="flex items-start gap-3 rounded-lg border border-border-card bg-surface px-4 py-3">
      <div className="pt-0.5">
        <Switch checked={checkRecipientDomain} onChange={change} busy={saving} labelledBy={`${id}-label`} describedBy={`${id}-desc`} />
      </div>
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-body-semibold text-heading">{t("emailDelivery.checkRecipientDomain")}</p>
        <p id={`${id}-desc`} className="text-exs text-muted mt-0.5">{t("emailDelivery.checkRecipientDomainDesc")}</p>
      </div>
    </div>
  );
}
