import useTranslation from "@modules/app/i18n/useTranslation";
import type { AiUsagePerson } from "../services/ai-usage.service";

/** Who made the calls: their name and email, or why there is none. */
export default function AiUsagePersonCell({ person }: { person: AiUsagePerson | null }) {
  const { t } = useTranslation();
  if (!person?.id) return <span className="text-muted">{t("aiUsage.noPerson")}</span>;
  if (!person.name && !person.email) return <span className="text-muted">{t("aiUsage.deletedPerson")}</span>;
  return (
    <div className="min-w-0">
      <p className="font-body-semibold text-heading truncate">{person.name ?? person.email}</p>
      {person.name && person.email && <p className="text-xs text-muted truncate">{person.email}</p>}
    </div>
  );
}
