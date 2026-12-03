import { describe, expect, it } from "vitest";
import { SETTINGS_FIELDS } from "@modules/workspace/domain/settings-sections";
import { SYSTEM_SETTINGS_SECTIONS } from "@modules/admin/domain/system-settings-sections";
import { ACCOUNT_PAGES } from "@modules/user/domain/account-pages";
import { SETTING_ATTR, SettingsField } from "./settings-menu";

/**
 * The settings search lists fields by hand, since a closed section cannot be read from the page.
 * This keeps that list and the pages together: every field the search offers has its mark on a
 * page to scroll to, and every mark on a page is a field the search finds.
 */
const sources = import.meta.glob<string>("/src/modules/**/*.tsx", { query: "?raw", import: "default", eager: true });

const marked = new Set<string>();
const pattern = new RegExp(`${SETTING_ATTR}="([^"]+)"`, "g");
for (const code of Object.values(sources)) {
  for (const match of code.matchAll(pattern)) marked.add(match[1]);
}

const menus: Record<string, SettingsField[][]> = {
  workspace: Object.values(SETTINGS_FIELDS),
  system: SYSTEM_SETTINGS_SECTIONS.map((s) => s.fields),
  account: ACCOUNT_PAGES.map((p) => p.fields),
};
const fields = Object.values(menus).flat(2);
const declared = new Set(fields.map((f) => f.id));
const scrolledTo = new Set(fields.map((f) => f.at ?? f.id));

describe("settings search fields", () => {
  it.each(Object.entries(menus))("gives each field of the %s settings its own id", (_, sections) => {
    const ids = sections.flat().map((f) => f.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("finds every field it offers marked on a page", () => {
    expect([...scrolledTo].filter((id) => !marked.has(id))).toEqual([]);
  });

  it("offers every field marked on a page", () => {
    expect([...marked].filter((id) => !declared.has(id))).toEqual([]);
  });

  it("points a field in a sheet at a mark that is a field of its own", () => {
    for (const f of fields) if (f.at) expect(declared).toContain(f.at);
  });
});
