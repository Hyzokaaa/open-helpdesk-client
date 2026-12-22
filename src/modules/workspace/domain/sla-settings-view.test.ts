import { describe, expect, it } from "vitest";
import { slaSettingsView } from "./sla-settings-view";

describe("slaSettingsView", () => {
  it("never shows the editable form when the policy could not be loaded", () => {
    expect(slaSettingsView({ loading: false, loadFailed: true })).toBe("load-error");
  });

  it("shows nothing while loading, also when trying again after a failure", () => {
    expect(slaSettingsView({ loading: true, loadFailed: false })).toBe("loading");
    expect(slaSettingsView({ loading: true, loadFailed: true })).toBe("loading");
  });

  it("shows the form once the policy was read", () => {
    expect(slaSettingsView({ loading: false, loadFailed: false })).toBe("form");
  });
});
