import { describe, expect, it } from "vitest";
import translations from "@modules/app/i18n/translations";
import { AUDIT_CATEGORIES, auditCategoryColor, auditCategoryLabel, auditCategoryOptions } from "./audit-categories";

const t = (key: string) => (translations as Record<string, { en: string }>)[key]?.en ?? key;

describe("audit categories", () => {
  it("has a translation for every category", () => {
    for (const category of AUDIT_CATEGORIES) {
      expect(auditCategoryLabel(category, t)).not.toBe(category);
    }
  });

  it("names a category in the reader's language, and an unknown one as stored", () => {
    expect(auditCategoryLabel("knowledge-base", t)).toBe("Knowledge Base");
    expect(auditCategoryLabel("something-new", t)).toBe("something-new");
    expect(auditCategoryLabel(null, t)).toBe("—");
  });

  it("offers every category, translated, to the filter", () => {
    const options = auditCategoryOptions(t);
    expect(options.map((o) => o.value)).toEqual([...AUDIT_CATEGORIES]);
    expect(options.find((o) => o.value === "config")?.label).toBe("Configuration");
    expect(options.find((o) => o.value === "notifications")?.label).toBe("Notifications");
  });

  it("colours a known category and greys an unknown one", () => {
    expect(auditCategoryColor("security")).toBe("red");
    expect(auditCategoryColor("something-new")).toBe("gray");
  });
});
