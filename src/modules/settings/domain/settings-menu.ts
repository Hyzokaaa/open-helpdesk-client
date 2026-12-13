import { TranslationKey, UI_LANGUAGES, translate } from "@modules/app/i18n/translations";

/**
 * A settings page with a menu and a page per section, shared by the workspace settings and the
 * system settings. Section ids are part of the URL (`…/settings/:section`) and stay stable when
 * groups are renamed or reordered; the group never goes into the URL.
 */

/**
 * A field inside a section, named by the translation of its label on the page, so the search
 * finds it in every language the app speaks and shows it in the person's own. Its id is
 * also on the page, as `data-setting="<id>"` on the block that holds it, so choosing it in the
 * search scrolls there. Every field has its mark and every mark its field
 * (settings-anchors.test.ts): a new setting needs both.
 */
export interface SettingsField {
  id: string;
  /** For a field inside a sheet or a list: the mark of what opens it, scrolled to instead. */
  at?: string;
  label: TranslationKey;
}

export interface MenuSection<Id extends string = string> {
  id: Id;
  group: string;
  /** Searched in every language; a menu without a search (the account pages) can leave it out. */
  title?: TranslationKey;
  /** Words people may search for that neither the title nor the fields say, in any language. */
  keywords: string[];
  /**
   * Holds tables or lists that use the page's whole width; the other sections keep a readable
   * column, so a form's fields do not stretch across a wide screen.
   */
  fullWidth?: boolean;
  /**
   * What the section holds, for the search: other sections are not loaded while one is open, so
   * their fields cannot be read from the page and are listed here.
   */
  fields: SettingsField[];
}

/** The attribute that marks a field on the page; see SettingsField. */
export const SETTING_ATTR = "data-setting";

/** What a settings page shows for a URL. */
export type MenuView<Id extends string = string> =
  | { kind: "section"; id: Id }
  /** The list of sections, on its own: narrow screens, where menu and section do not fit side by side. */
  | { kind: "index" }
  /** Replace the URL: with a section id, go there; with null, to the bare settings address. */
  | { kind: "redirect"; to: Id | null }
  | { kind: "none" };

/**
 * The bare settings address stays valid for good (emails already sent link to it): on a wide
 * screen it opens the first section the person may see, on a narrow one the list. An unknown
 * section, or one they may not see, goes back to the bare address instead of failing.
 */
export function resolveMenuView<Id extends string>(requested: string | undefined, visible: MenuSection<Id>[], wide: boolean): MenuView<Id> {
  if (visible.length === 0) return { kind: "none" };
  if (requested) {
    const match = visible.find((s) => s.id === requested);
    return match ? { kind: "section", id: match.id } : { kind: "redirect", to: null };
  }
  return wide ? { kind: "redirect", to: visible[0].id } : { kind: "index" };
}

/** One search result: a section, and the field in it that matched, if it was a field. */
export interface MenuSearchResult<Id extends string = string> {
  id: Id;
  field: string | null;
  /** The field's mark on the page, to scroll to it. */
  fieldId: string | null;
}

export const foldText = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = (query: string) => foldText(query).split(/\s+/).filter(Boolean);
const matches = (text: string, ws: string[]) => {
  const haystack = foldText(text);
  return ws.every((w) => haystack.includes(w));
};

/** A text in every language the app speaks: what the search matches, whatever the person's own. */
const inEveryLanguage = (key: TranslationKey) => UI_LANGUAGES.map((l) => translate(key, l.code)).join(" ");

/**
 * What a search finds, best first: sections by their title or keywords, then the fields inside
 * them, named in the person's language. Titles and fields match in every language of the app,
 * so "password" still finds "Contraseña SMTP" for someone using Spanish, and "colour" the colour
 * palette for someone using American English. Accents and case do not matter, and with several
 * words every one must match.
 */
export function searchMenu<Id extends string>(
  sections: MenuSection<Id>[],
  query: string,
  lang: string,
  limit = 8,
): MenuSearchResult<Id>[] {
  const ws = words(query);
  if (ws.length === 0) return [];
  const bySection: MenuSearchResult<Id>[] = sections
    .filter((s) => matches([s.title ? inEveryLanguage(s.title) : "", ...s.keywords].join(" "), ws))
    .map((s) => ({ id: s.id, field: null, fieldId: null }));
  const byField: MenuSearchResult<Id>[] = sections.flatMap((s) =>
    s.fields
      // "webhook url" finds the Endpoint URL of the webhooks: the section's name may complete a
      // field's, as long as some word is the field's own
      .filter((f) => {
        const label = inEveryLanguage(f.label);
        return matches(`${label} ${s.title ? inEveryLanguage(s.title) : ""}`, ws) && ws.some((w) => foldText(label).includes(w));
      })
      .map((f) => ({ id: s.id, field: translate(f.label, lang), fieldId: f.at ?? f.id })),
  );
  return [...bySection, ...byField].slice(0, limit);
}
