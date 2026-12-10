import { describe, expect, it } from "vitest";
import translations, { translate, uiLanguageOf, type TranslationKey } from "./translations";
import enGb from "./translations.en-gb";

/** American spellings the app uses, outside {placeholders}; each needs its British text. */
const AMERICAN = /\b(organi[zs]\w*|colors?|colored|canceled|canceling|centers?|(un)?authoriz\w*|\w+iz(e|ed|es|ing|ation)|behavior|favorite|license|analyze|catalog|gray)\b/i;
const BRITISH_SAME = new Set(["size", "sizes", "resize", "resized", "resizes", "resizing", "seize", "prize", "capsize"]);

const americanWord = (text: string) =>
  (text.replace(/\{[^}]*\}/g, " ").match(new RegExp(AMERICAN, "gi")) ?? []).find((w) => !BRITISH_SAME.has(w.toLowerCase()) && /z|or\b|ors\b|ored\b|eled|eling|er\b|ers\b|ense|og\b|ray/i.test(w));

describe("English (British)", () => {
  it("has a British text for every English one with an American spelling", () => {
    const missing = Object.entries(translations)
      .filter(([key, entry]) => americanWord(entry.en) && !enGb[key as TranslationKey])
      .map(([key, entry]) => `${key}: ${entry.en}`);
    expect(missing).toEqual([]);
  });

  it("only overrides keys that exist, with a text that differs and keeps the placeholders", () => {
    for (const [key, text] of Object.entries(enGb)) {
      const entry = translations[key as TranslationKey];
      expect(entry, key).toBeDefined();
      expect(text, key).not.toBe(entry.en);
      expect(text.match(/\{[^}]*\}/g) ?? [], key).toEqual(entry.en.match(/\{[^}]*\}/g) ?? []);
      expect(americanWord(text), key).toBeUndefined();
    }
  });
});

describe("uiLanguageOf", () => {
  it("reads any code as one of the languages the pickers offer", () => {
    expect(uiLanguageOf("en-GB").short).toBe("EN-GB");
    expect(uiLanguageOf("en-gb").short).toBe("EN-GB");
    expect(uiLanguageOf("en").short).toBe("EN-US");
    expect(uiLanguageOf("en-US").short).toBe("EN-US");
    expect(uiLanguageOf("es-CU").short).toBe("ES");
    expect(uiLanguageOf("fr").short).toBe("EN-US");
  });
});

describe("translate", () => {
  it("reads British English from its own file and falls back to American English", () => {
    expect(translate("organizations.title", "en-GB")).toBe("Organisations");
    expect(translate("organizations.title", "en-gb")).toBe("Organisations");
    expect(translate("organizations.title", "en")).toBe("Organizations");
    expect(translate("nav.signOut", "en-GB")).toBe("Sign Out");
  });

  it("takes a language's base, so a browser's es-CU reads Spanish", () => {
    expect(translate("nav.signOut", "es")).toBe("Cerrar Sesión");
    expect(translate("nav.signOut", "es-CU")).toBe("Cerrar Sesión");
    expect(translate("nav.signOut", "fr")).toBe("Sign Out");
    expect(translate("no.such.key", "en-GB")).toBe("no.such.key");
  });
});
