import { http } from "@modules/app/modules/http/domain/http";
import { uiLanguageOf } from "@modules/app/i18n/translations";

/** A changelog text; 'en-GB' only where the British spelling differs. */
export interface ChangelogText {
  en: string;
  es: string;
  "en-GB"?: string;
}

export type ChangelogFeature = ChangelogText;

/** The text in the reader's language: Spanish, British English where it differs, English otherwise. */
export function changelogText(text: ChangelogText, lang: string): string {
  const code = uiLanguageOf(lang).code;
  if (code === "es") return text.es;
  return (code === "en-GB" && text["en-GB"]) || text.en;
}

export interface ChangelogCategory {
  title: ChangelogText;
  features: ChangelogFeature[];
}

export interface ChangelogVersion {
  version: string;
  date: string;
  categories: ChangelogCategory[];
}

export async function getChangelog(): Promise<ChangelogVersion[]> {
  try {
    const res = await http.get<ChangelogVersion[]>("/changelog");
    return res.data;
  } catch {
    return [];
  }
}
