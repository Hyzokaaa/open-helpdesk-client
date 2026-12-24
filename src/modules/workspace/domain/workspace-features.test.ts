import { describe, expect, it } from "vitest";
import translations, { type TranslationKey } from "@modules/app/i18n/translations";
import { SETTINGS_SECTIONS } from "./settings-sections";
import { WORKSPACE_FEATURES, hasFeature, servedDomain } from "./workspace-features";

describe("The features of a workspace", () => {
  it("are all there unless the server says otherwise, older servers included", () => {
    expect(hasFeature(undefined, "sla")).toBe(true);
    expect(hasFeature([], "sla")).toBe(true);
    expect(hasFeature(["api", "sla"], "sla")).toBe(false);
  });

  it("say what each one is in both languages", () => {
    for (const feature of WORKSPACE_FEATURES) {
      const text = translations[`feature.about.${feature}` as TranslationKey];
      expect(text?.en, feature).toBeTruthy();
      expect(text?.es, feature).toBeTruthy();
    }
  });

  it("mark the settings pages that are about one of them", () => {
    expect(SETTINGS_SECTIONS.filter((s) => s.feature).map((s) => [s.id, s.feature])).toEqual([
      ["email-templates", "email-templates"], ["sla", "sla"], ["custom-domain", "custom-domain"],
      ["api-keys", "api"], ["webhooks", "webhooks"], ["ai-usage", "ai"],
    ]);
  });

  it("a workspace is served on its domain only while verified and it has custom domains", () => {
    const workspace = { customDomain: "help.acme.com", customDomainVerified: true };
    expect(servedDomain(workspace)).toBe("help.acme.com");
    expect(servedDomain({ ...workspace, unavailableFeatures: ["custom-domain"] })).toBeNull();
    expect(servedDomain({ ...workspace, customDomainVerified: false })).toBeNull();
  });
});
