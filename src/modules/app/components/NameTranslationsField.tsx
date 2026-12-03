import useTranslation from "@modules/app/i18n/useTranslation";
import { isTranslated, type LocalizedName } from "@modules/app/i18n/localized-name";

interface Props {
  /** The name as typed now, trimmed. */
  name: string;
  /** What is saved, when editing; null when creating. */
  original: LocalizedName | null;
  /** Saving empty gives a built-in item its built-in name back, translations and all. */
  restoresBuiltIn?: boolean;
}

/** A language's name in the reader's language ("inglés", "English"…), or its code when the browser cannot say. */
function languageName(code: string, reader: string): string {
  try {
    return new Intl.DisplayNames([reader], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Under a name field of something that may read in each person's language (a status, a category):
 * its translations while it has them, a warning that a rename drops them, or, for a name an admin
 * writes, that it reads the same in every language. It never names a language in its texts.
 */
export default function NameTranslationsField({ name, original, restoresBuiltIn = false }: Props) {
  const { t, lang } = useTranslation();
  const translated = !!original && isTranslated(original);
  const renamed = !!original && name !== "" && name !== original.name;

  if (restoresBuiltIn) return null;

  if (translated && renamed) {
    return (
      <p role="status" className="mt-2 rounded-md bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
        {t("nameTranslations.renameDrops").replace("{name}", name)}
      </p>
    );
  }

  if (translated) {
    const entries = Object.entries(original.translations ?? {}).sort(([a], [b]) => a.localeCompare(b));
    return (
      <div className="mt-3">
        <p className="text-xs font-body-semibold text-heading mb-1">{t("nameTranslations.title")}</p>
        <dl className="rounded-md border border-border-card divide-y divide-border-row text-xs">
          {entries.map(([code, value]) => (
            <div key={code} className="flex justify-between gap-3 px-3 py-1.5">
              <dt className="text-muted">{languageName(code, lang)}</dt>
              <dd className="text-heading text-right break-words min-w-0">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-exs text-muted mt-1">{t("nameTranslations.hint")}</p>
      </div>
    );
  }

  return (
    <p className="mt-2 rounded-md bg-blue-50 dark:bg-blue-900/20 px-3 py-2 text-xs text-blue-800 dark:text-blue-300">
      {t("nameTranslations.sameEverywhere").replace("{name}", name || "…")}
    </p>
  );
}
