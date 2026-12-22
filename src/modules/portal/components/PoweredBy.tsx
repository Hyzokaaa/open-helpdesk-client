import useTranslation from "@modules/app/i18n/useTranslation";
import { PROJECT_URL } from "@modules/app/domain/constants/env";

/** The portal's footer: "Powered by" in grey and the product name as a visible link to the project's site. */
export default function PoweredBy() {
  const { t } = useTranslation();
  return (
    <p className="text-center text-xs mt-6 text-gray-400 dark:text-gray-500">
      {t("portal.poweredBy")}{" "}
      <a
        href={PROJECT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary-600 dark:text-primary-400 underline decoration-primary-600/30 underline-offset-2 hover:decoration-primary-600 dark:decoration-primary-400/30 dark:hover:decoration-primary-400 transition-colors"
      >
        Open Helpdesk
      </a>
    </p>
  );
}
