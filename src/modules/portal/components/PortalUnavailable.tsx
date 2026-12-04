import useTranslation from "@modules/app/i18n/useTranslation";

/**
 * A portal, ticket link or help center whose workspace is not available for now (suspended by the
 * installation's administrators). Neutral on purpose: it does not say why, nor that it was suspended.
 */
export default function PortalUnavailable() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 px-4" role="alert">
      <div className="text-center max-w-sm">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">{t("portal.unavailableTitle")}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">{t("portal.unavailableHint")}</p>
      </div>
    </div>
  );
}
