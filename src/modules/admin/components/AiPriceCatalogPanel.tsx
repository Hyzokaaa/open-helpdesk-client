import { useEffect, useId, useState } from "react";
import { toast } from "react-toastify";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import AiPriceSourceNote from "./AiPriceSourceNote";
import { AiPriceCatalogStatus, getAiPriceCatalog, refreshAiPrices, setAiPriceAutoRefresh } from "../services/system-ai.service";

/**
 * The switch to download the published AI prices every day (off by default: it calls a third
 * party), and where the prices in use come from. Without it, those of each version are used.
 */
export default function AiPriceCatalogPanel({ onChanged }: { onChanged?: () => void }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const labelId = useId();
  const hintId = useId();
  const [status, setStatus] = useState<AiPriceCatalogStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    getAiPriceCatalog().then(setStatus).catch(() => setStatus(null));
  }, []);

  const toggle = async (autoRefresh: boolean) => {
    setSaving(true);
    try {
      setStatus(await setAiPriceAutoRefresh(autoRefresh));
    } catch (err) {
      toast.error((err as HttpResponseError).message);
    } finally {
      setSaving(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      const result = await refreshAiPrices();
      if (result.status === "refreshed") toast.success(t("systemAi.prices.refreshed").replace("{models}", String(result.models)));
      else if (result.status === "failed") toast.error(t("systemAi.prices.refreshFailed"));
      setStatus(await getAiPriceCatalog());
      onChanged?.();
    } catch (err) {
      toast.error((err as HttpResponseError).message);
    } finally {
      setRefreshing(false);
    }
  };

  if (!status) return null;

  return (
    <section data-setting="system-ai-price-refresh" aria-labelledby={labelId} className="px-3 py-2.5 rounded-lg border border-border-card bg-surface space-y-2">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 id={labelId} className="text-xs text-body font-body-semibold">{t("systemAi.prices.autoRefresh")}</h3>
          <p id={hintId} className="text-exs text-muted mt-0.5">{t("systemAi.prices.autoRefreshHint").replace("{source}", status.source.name)}</p>
        </div>
        <Switch checked={status.autoRefresh} onChange={toggle} busy={saving} labelledBy={labelId} describedBy={hintId} />
      </div>

      <AiPriceSourceNote status={status} />
      {status.lastError && (
        <p className="text-exs text-amber-700 dark:text-amber-300">
          {t("systemAi.prices.lastFailed").replace("{date}", status.lastAttemptAt ? formatDate(status.lastAttemptAt) : "")}
        </p>
      )}

      {status.autoRefresh && <Button size="xs" color="light" onClick={refresh} loading={refreshing}>{t("systemAi.prices.refreshNow")}</Button>}
    </section>
  );
}
