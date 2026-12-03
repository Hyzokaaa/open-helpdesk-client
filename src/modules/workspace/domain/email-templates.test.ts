import { describe, expect, it } from "vitest";
import { changedLanguages, effectFor, footerHoursMissing, isBlank, normalizeTexts, pickLanguage, sameTexts, templateStatus, variableState, variablesIn } from "./email-templates";
import type { EmailTemplateDetail } from "../services/email-template.service";

const variables = [
  { name: "customer_name", kinds: ["received", "reply"] as const },
  { name: "agent_name", kinds: ["reply"] as const },
].map((v) => ({ ...v, kinds: [...v.kinds] }));

describe("variables", () => {
  it("reads them as the server does, spaces inside included", () => {
    expect(variablesIn("Hi {{ customer_name }}, {{ticket_reference}}")).toEqual(["customer_name", "ticket_reference"]);
  });

  it("tells one that means nothing in this email from one that does not exist", () => {
    expect(variableState("customer_name", "received", variables)).toBe("ok");
    expect(variableState("agent_name", "received", variables)).toBe("unavailable");
    expect(variableState("ticket_colour", "received", variables)).toBe("unknown");
  });
});

describe("texts", () => {
  it("takes an empty paragraph from the editor as nothing written", () => {
    expect(isBlank("<p></p>")).toBe(true);
    expect(isBlank("<p><br></p>")).toBe(true);
    expect(isBlank("<p>Hi</p>")).toBe(false);
    expect(normalizeTexts(["subject", "body"], { subject: "  Got it ", body: "<p></p>" })).toEqual({ subject: "Got it", body: null });
  });

  it("finds the languages changed against what is saved, not the ones only reformatted", () => {
    const detail = { kind: "received", mailboxId: null, fields: ["subject", "headline", "body"], saved: { en: { subject: "Got it", headline: null, body: null, updatedAt: null, updatedById: null } }, workspace: null, builtin: {} } as EmailTemplateDetail;
    expect(sameTexts(detail.fields, { subject: "Got it ", body: "<p></p>" }, detail.saved.en)).toBe(true);
    expect(changedLanguages(detail, { en: { subject: "Got it" }, es: { subject: "Recibido" } })).toEqual(["es"]);
  });
});

describe("what a customer receives", () => {
  const app = ["en", "es"];

  it("picks the reader's language, then the workspace's, then any written", () => {
    expect(pickLanguage(["en", "es"], "es-ES", "en", app)).toBe("es");
    expect(pickLanguage(["en"], "es", "fr", app)).toBe("en");
    expect(pickLanguage(["fr"], "es", null, app)).toBe("fr");
  });

  it("takes the address's own text only while it has them on, even in another language", () => {
    const base = { lang: "es", workspaceLang: "es", appLanguages: app, workspaceWritten: ["es"], mailboxWritten: ["en"] };
    expect(effectFor({ ...base, mailboxEnabled: true })).toEqual({ source: "mailbox", lang: "en" });
    expect(effectFor({ ...base, mailboxEnabled: false })).toEqual({ source: "workspace", lang: "es" });
  });

  it("falls back to the app's text in the reader's language, else the workspace's, else English", () => {
    expect(effectFor({ lang: "es", workspaceLang: "en", appLanguages: app, workspaceWritten: [] })).toEqual({ source: "builtin", lang: "es" });
    expect(effectFor({ lang: "fr", workspaceLang: "es", appLanguages: app, workspaceWritten: [] })).toEqual({ source: "builtin", lang: "es" });
    expect(effectFor({ lang: "fr", workspaceLang: "de", appLanguages: app, workspaceWritten: [] })).toEqual({ source: "builtin", lang: "en" });
  });
});

describe("list state", () => {
  it("says which languages a written email lacks, and nothing for the app's text", () => {
    expect(templateStatus(["en", "es"], [])).toEqual({ customized: false, missing: [] });
    expect(templateStatus(["en", "es"], ["en"])).toEqual({ customized: true, missing: ["es"] });
  });

  it("flags the footer hours missing in a language only when some are written", () => {
    expect(footerHoursMissing(["en", "es"], {})).toEqual([]);
    expect(footerHoursMissing(["en", "es"], { en: "Mon-Fri", es: " " })).toEqual(["es"]);
  });
});
