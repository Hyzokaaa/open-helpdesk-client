import { browserLanguage, translate } from "@modules/app/i18n/translations";

/** A text of the portal in this browser's language: the one picked, else the browser's own. */
export function portalText(key: string): string {
  return translate(key, browserLanguage());
}
