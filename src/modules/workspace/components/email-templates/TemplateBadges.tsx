import useTranslation from "@modules/app/i18n/useTranslation";
import type { TemplateStatus } from "../../domain/email-templates";

const BADGE = "inline-flex items-center text-[11px] font-body-semibold px-2 py-0.5 rounded-full border whitespace-nowrap";

/** Whether the workspace wrote an email, and the languages it is missing in. */
export function TemplateBadges({ status }: { status: TemplateStatus }) {
  const { t } = useTranslation();
  if (!status.customized) {
    return <span className={`${BADGE} border-border-card bg-surface text-muted`}>{t("emailTemplates.badge.default")}</span>;
  }
  return (
    <>
      <span className={`${BADGE} border-primary/30 bg-primary/10 text-primary`}>{t("emailTemplates.badge.customized")}</span>
      {status.missing.length > 0 && (
        <span className={`${BADGE} border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300`}>
          {t("emailTemplates.badge.missing").replace("{languages}", status.missing.map((l) => l.toUpperCase()).join(", "))}
        </span>
      )}
    </>
  );
}
