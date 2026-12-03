import { describe, expect, it } from "vitest";
import { SettingsAccess, SETTINGS_SECTIONS, SETTINGS_FIELDS, movedSettingsSection, resolveSettingsView, searchSettings, visibleSettingsSections } from "./settings-sections";

const admin: SettingsAccess = { isSystemAdmin: false, isOwner: false, canManageSettings: true, canManageAnalytics: true };
const sysadmin: SettingsAccess = { isSystemAdmin: true, isOwner: false, canManageSettings: true, canManageAnalytics: true };
const analyticsOnly: SettingsAccess = { isSystemAdmin: false, isOwner: false, canManageSettings: false, canManageAnalytics: true };
const nobody: SettingsAccess = { isSystemAdmin: false, isOwner: false, canManageSettings: false, canManageAnalytics: false };

const ids = (access: SettingsAccess) => visibleSettingsSections(access).map((s) => s.id);

describe("visibleSettingsSections", () => {
  it("shows a workspace admin everything but deleting the workspace", () => {
    expect(ids(admin)).toEqual(SETTINGS_SECTIONS.map((s) => s.id).filter((id) => id !== "delete"));
  });

  it("lets the owner and a system admin delete the workspace", () => {
    expect(ids({ ...admin, isOwner: true })).toContain("delete");
    expect(ids(sysadmin)).toContain("delete");
  });

  it("shows whoever only manages analytics just General and Analytics", () => {
    expect(ids(analyticsOnly)).toEqual(["general", "analytics"]);
  });

  it("shows an owner without settings permissions what workspace it is before deleting it", () => {
    expect(ids({ ...nobody, isOwner: true })).toEqual(["general", "delete"]);
  });

  it("shows nothing to someone who may not manage any setting", () => {
    expect(ids(nobody)).toEqual([]);
  });
});

describe("resolveSettingsView", () => {
  it("opens the first section on a wide screen at the bare /settings, which old emails link to", () => {
    expect(resolveSettingsView(undefined, admin, true)).toEqual({ kind: "redirect", to: "general" });
    expect(resolveSettingsView(undefined, analyticsOnly, true)).toEqual({ kind: "redirect", to: "general" });
  });

  it("shows the list of sections on a narrow screen at the bare /settings", () => {
    expect(resolveSettingsView(undefined, admin, false)).toEqual({ kind: "index" });
  });

  it("opens a section the person may see, on any screen", () => {
    expect(resolveSettingsView("email", admin, true)).toEqual({ kind: "section", id: "email" });
    expect(resolveSettingsView("email", admin, false)).toEqual({ kind: "section", id: "email" });
  });

  it("has no redirects for the old email pages: they are unknown sections now", () => {
    for (const old of ["email-addresses", "mailboxes", "email-sender"]) {
      expect(movedSettingsSection(old)).toBeNull();
      expect(resolveSettingsView(old, admin, true)).toEqual({ kind: "redirect", to: null });
    }
    expect(SETTINGS_SECTIONS.map((s) => s.id)).not.toContain("email-addresses");
    expect(SETTINGS_SECTIONS.find((s) => s.id === "email")?.group).toBe("channels");
    expect(movedSettingsSection("email-language")).toEqual({ to: "general" });
    expect(movedSettingsSection("branding")).toBeNull();
  });

  it("goes back to /settings for an unknown section", () => {
    expect(resolveSettingsView("nope", admin, true)).toEqual({ kind: "redirect", to: null });
  });

  it("goes back to /settings for a section the person may not see, also by URL", () => {
    expect(resolveSettingsView("delete", admin, true)).toEqual({ kind: "redirect", to: null });
    expect(resolveSettingsView("mailboxes", analyticsOnly, false)).toEqual({ kind: "redirect", to: null });
    expect(resolveSettingsView("email", analyticsOnly, false)).toEqual({ kind: "redirect", to: null });
  });

  it("says there is nothing to show to someone without any setting", () => {
    expect(resolveSettingsView(undefined, nobody, true)).toEqual({ kind: "none" });
    expect(resolveSettingsView("general", nobody, false)).toEqual({ kind: "none" });
  });
});

describe("searchSettings", () => {
  const sections = visibleSettingsSections(admin);
  const found = (q: string, lang = "es") => searchSettings(sections, q, lang).map((r) => (r.field ? `${r.field} · ${r.id}` : r.id));

  it("finds a section by a technical word", () => {
    expect(found("smtp")[0]).toBe("email");
    expect(found("IMAP")[0]).toBe("email");
    expect(found("remitente")[0]).toBe("email");
    expect(found("element")[0]).toBe("matrix");
    expect(found("sala")[0]).toBe("matrix");
  });

  it("finds the email section by its name and its group's, in either language", () => {
    expect(found("Email", "en")[0]).toBe("email");
    expect(found("correo")[0]).toBe("email");
    expect(found("Channels", "en")[0]).toBe("email");
    expect(found("canales")[0]).toBe("email");
    expect(found("smtp", "en")[0]).toBe("email");
    expect(found("imap", "en")[0]).toBe("email");
  });

  it("finds the new email fields", () => {
    expect(found("conectar un buzón")).toContain("Conectar un buzón · email");
    expect(found("customer emails", "en")).toContain("email");
    expect(found("read emails from", "en")).toContain("Read emails from · email");
  });

  it("finds a field inside a section, named in the person's language", () => {
    expect(found("logo")).toContain("Logo · branding");
    expect(found("prefijo")).toContain("Prefijo · ticket-references");
    expect(found("prefix", "en")).toContain("Prefix · ticket-references");
  });

  it("matches a field in every language of the app and ignores accents and case", () => {
    expect(found("password")).toEqual(expect.arrayContaining(["Contraseña del buzón · email", "Contraseña para enviar · email"]));
    expect(found("CONTRASENA")).toContain("Contraseña del buzón · email");
    // British spelling, for someone using American English
    expect(found("colour", "en")).toContain("Color Palette · branding");
  });

  it("lets the section name complete a field's, as long as a word is the field's own", () => {
    expect(found("webhook url", "en")).toContain("Endpoint URL · webhooks");
    expect(found("webhooks", "en")[0]).toBe("webhooks");
  });

  it("points a field at its mark on the page, or at what opens its sheet", () => {
    const first = (q: string) => searchSettings(sections, q, "en").find((r) => r.field);
    expect(first("logo")?.fieldId).toBe("branding-logo");
    expect(first("imap server")?.fieldId).toBe("connect-mailbox");
  });

  it("lists sections before fields, and needs every word", () => {
    const results = found("correo salida");
    expect(results[0]).toBe("email");
  });

  it("only searches what the person may see", () => {
    const limited = searchSettings(visibleSettingsSections({ ...admin, canManageSettings: false }), "smtp", "en");
    expect(limited).toEqual([]);
  });

  it("finds nothing for an empty search", () => {
    expect(found("   ")).toEqual([]);
  });

  it("lists fields for every section", () => {
    for (const s of sections) expect(SETTINGS_FIELDS[s.id].length).toBeGreaterThan(0);
  });
});
