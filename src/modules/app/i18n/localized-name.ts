/**
 * A name somebody wrote in one language, with what it is called in others when it has them: the
 * built-in statuses and categories come with one for each language the app is written in; one an
 * admin creates or renames has none, and reads the same in every language.
 */
export interface LocalizedName {
  name: string;
  /** By language code ("en", "es"…); empty or missing when it reads the same everywhere. */
  translations?: Record<string, string> | null;
}

/**
 * The name in a language: its translation there, else its base language's (British English reads
 * the English one), else the name as written.
 */
export function nameIn(localized: LocalizedName, lang: string | null | undefined): string {
  const translations = localized.translations ?? {};
  if (lang) {
    if (translations[lang]) return translations[lang];
    const base = lang.split("-")[0].toLowerCase();
    if (translations[base]) return translations[base];
  }
  return localized.name;
}

/** Whether it reads in each person's language (it has translations) or the same everywhere. */
export function isTranslated(localized: LocalizedName): boolean {
  return Object.keys(localized.translations ?? {}).length > 0;
}
