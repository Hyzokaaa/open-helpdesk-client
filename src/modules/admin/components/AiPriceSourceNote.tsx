import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { formatListDate } from "../domain/ai-settings";
import type { AiPriceCatalogStatus } from "../services/system-ai.service";

/**
 * Where the published AI prices come from: who publishes them (linked), the date of the list in use
 * and whether it came with this version or was downloaded; the licence where asked.
 */
export default function AiPriceSourceNote({ status, withLicence = false }: { status: AiPriceCatalogStatus; withLicence?: boolean }) {
  const { t, lang } = useTranslation();
  const formatDate = useFormatDate();
  const date = status.listVersion ? formatListDate(status.listVersion, lang) : "";
  const list = !status.listVersion
    ? t("systemAi.prices.noList")
    : status.origin === "downloaded"
      ? t("systemAi.prices.listDownloaded").replace("{date}", date).replace("{when}", status.fetchedAt ? formatDate(status.fetchedAt) : date)
      : t("systemAi.prices.listRelease").replace("{date}", date);

  return (
    <p className="text-exs text-muted" data-testid="ai-price-source">
      {t("systemAi.prices.sourceLabel")}{" "}
      <a href={status.source.site} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{status.source.name}</a>
      {withLicence && <> ({status.source.licence})</>}
      {" · "}{list}
    </p>
  );
}
