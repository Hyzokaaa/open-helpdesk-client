import { describe, expect, it } from "vitest";
import { changelogText } from "./changelog.service";

describe("changelogText", () => {
  const british = { en: "Custom color palette", es: "Paleta de colores", "en-GB": "Custom colour palette" };
  const neutral = { en: "Faster search", es: "Búsqueda más rápida" };

  it("reads the British text in British English, and the English one where there is none", () => {
    expect(changelogText(british, "en-GB")).toBe("Custom colour palette");
    expect(changelogText(neutral, "en-GB")).toBe("Faster search");
  });

  it("reads English in American English and Spanish in any Spanish", () => {
    expect(changelogText(british, "en")).toBe("Custom color palette");
    expect(changelogText(british, "es")).toBe("Paleta de colores");
    expect(changelogText(british, "es-CU")).toBe("Paleta de colores");
  });
});
