import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "react-toastify";
import Select from "@modules/app/modules/ui/components/Select/Select";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { DeletedItemsSettings, getDeletedItemsSettings, updateDeletedItemsSettings } from "../services/deleted-items.service";

/** The usual choices; a value set some other way (the API) is offered too, so it shows as it is. */
const PRESETS: (number | null)[] = [null, 30, 90, 180, 365];

/**
 * System settings section: how long deleted items are kept, always (the default) or a number of
 * days, then erased for good. The items themselves are in Administration → Deleted items.
 */
export default function DeletedItemsRetention() {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [settings, setSettings] = useState<DeletedItemsSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  /** A shorter keep (or a first one) erases data for good: asked before it is saved */
  const [confirming, setConfirming] = useState<number | null>(null);

  useEffect(() => {
    getDeletedItemsSettings().then(setSettings).catch(() => setFailed(true));
  }, []);

  const options = useMemo(() => {
    const current = settings?.retentionDays ?? null;
    return PRESETS.includes(current) ? PRESETS : [...PRESETS, current].sort((a, b) => (a ?? -1) - (b ?? -1));
  }, [settings]);

  if (failed) return <p className="text-sm text-danger">{t("deletedItems.retentionLoadError")}</p>;
  if (!settings) return <div className="flex justify-center py-8"><Spinner width={20} /></div>;

  const save = async (days: number | null) => {
    setConfirming(null);
    setSaving(true);
    try {
      setSettings(await updateDeletedItemsSettings(days));
      toast.success(t("deletedItems.retentionSaved"));
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("deletedItems.retentionError"));
    } finally {
      setSaving(false);
    }
  };

  const change = (days: number | null) => {
    if (days === settings.retentionDays) return;
    const erasesMore = days !== null && (settings.retentionDays === null || days < settings.retentionDays);
    if (erasesMore) setConfirming(days);
    else save(days);
  };

  return (
    <div>
      <p className="text-xs text-muted mb-3">
        {t("deletedItems.retention.intro")}{" "}
        <Link to="/dashboard/admin/deleted" className="text-primary hover:underline">{t("deletedItems.retention.seeItems")}</Link>
      </p>
      <div data-setting="system-deleted-items-retention" className="space-y-2">
        <div className="sm:w-64">
          <FormInput label={t("deletedItems.retention")}>
            <Select
              options={options}
              label={(d) => (d === null ? t("deletedItems.retention.always") : t("deletedItems.retention.days").replace("{days}", String(d)))}
              value={(d) => d === settings.retentionDays}
              onChange={change}
              disabled={saving}
            />
          </FormInput>
        </div>
        <p className="text-xs text-muted">
          {settings.retentionDays === null
            ? t("deletedItems.retention.alwaysHint")
            : t("deletedItems.retention.daysHint")
                .replace("{days}", String(settings.retentionDays))
                .replace("{date}", formatDate(settings.nextRunAt))}
        </p>
      </div>
      {confirming !== null && (
        <ConfirmModal
          title={t("deletedItems.retentionConfirmTitle")}
          message={t("deletedItems.retentionConfirm").replace(/\{days\}/g, String(confirming)).replace("{date}", formatDate(settings.nextRunAt))}
          confirmLabel={t("deletedItems.retentionConfirmAction").replace("{days}", String(confirming))}
          danger
          busy={saving}
          onConfirm={() => save(confirming)}
          onCancel={() => setConfirming(null)}
        />
      )}
    </div>
  );
}
