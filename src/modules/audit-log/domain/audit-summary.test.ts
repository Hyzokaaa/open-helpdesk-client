import { describe, expect, it } from "vitest";
import translations from "@modules/app/i18n/translations";
import {
  actionLabelKey,
  commentPreview,
  emailReasonText,
  isSkippedEmailSend,
  describeChanges,
  emailSummary,
  emailTemplateSummary,
  ticketReferencesConvertedSummary,
  isEmailAction,
  isEmailProblem,
  metadataValueLabel,
  ticketStatusName,
  ticketStatusOrder,
  isTechnicalField,
  matrixNoticeSummary,
  fieldLabel,
  formatChange,
  formatChangeValue,
  isUlid,
  resolveReference,
  type ReferenceNames,
} from "./audit-summary";

const translator = (lang: "en" | "es") => (key: string) => {
  const entry = (translations as Record<string, Record<string, string>>)[key];
  return entry ? entry[lang] ?? entry.en : key;
};
const en = translator("en");
const es = translator("es");

const DEP = "01M441QPHCT65PYMK5315F05A2";
const ORG = "01M441QPHCT65PYMK5315F05A3";
const PROJ = "01M441QPHCT65PYMK5315F05A4";

describe("Comment preview", () => {
  it("previews old HTML entries and new plain-text ones the same way, truncated", () => {
    expect(commentPreview('<p>Primera versión</p>')).toBe("Primera versión");
    expect(commentPreview("Primera versión")).toBe("Primera versión");
    expect(commentPreview(`<p>${"a".repeat(80)}</p>`)).toBe("a".repeat(50) + "...");
    expect(commentPreview(undefined)).toBe("");
  });
});

describe("field labels", () => {
  it("translates ticket fields in English and Spanish", () => {
    expect(fieldLabel("departmentId", en)).toBe("Department");
    expect(fieldLabel("departmentId", es)).toBe("Departamento");
    expect(fieldLabel("tagIds", es)).toBe("Etiquetas");
    expect(fieldLabel("priority", es)).toBe("Prioridad");
    expect(fieldLabel("name", es)).toBe("Nombre");
  });

  it("keeps the key of a field without a translation", () => {
    expect(fieldLabel("someNewField", en)).toBe("someNewField");
  });
});

describe("id to label resolution", () => {
  const names: ReferenceNames = { departmentId: new Map([[DEP, "Soporte"]]) };

  it("uses the loaded name, deleted when the data was loaded, unavailable when it was not", () => {
    expect(resolveReference("departmentId", DEP, names, en)).toBe("Soporte");
    expect(resolveReference("departmentId", ORG, names, es)).toBe("(eliminado)");
    expect(resolveReference("projectId", PROJ, names, en)).toBe("(unavailable)");
  });

  it("prefers the label stored with the entry and translates priorities", () => {
    expect(formatChangeValue("departmentId", DEP, "Support (old name)", names, en)).toBe("Support (old name)");
    expect(formatChangeValue("priority", "high", undefined, names, es)).toBe("Alta");
    expect(formatChangeValue("projectId", null, undefined, names, en)).toBe("—");
    expect(formatChangeValue("tagIds", ["t1", "t2"], undefined, { tagIds: new Map([["t1", "urgent"]]) }, en)).toBe("urgent, (deleted)");
  });

  it("never shows a raw ULID", () => {
    expect(isUlid(DEP)).toBe(true);
    expect(isUlid("hello")).toBe(false);
    expect(formatChangeValue("somethingId", DEP, undefined, {}, en)).toBe("(unavailable)");
  });
});

describe("ticket update changes", () => {
  it("describes an old entry with ids through workspace data, without a ULID", () => {
    const metadata = {
      ticketName: "No puedo acceder",
      before: { name: "No puedo acceder", priority: "low", projectId: null, departmentId: null, organizationId: null },
      after: { name: "No puedo acceder", priority: "high", projectId: PROJ, departmentId: DEP, organizationId: ORG },
    };
    const names: ReferenceNames = { departmentId: new Map([[DEP, "Soporte"]]), organizationId: new Map(), projectId: new Map([[PROJ, "Migración"]]) };
    const text = describeChanges(metadata, names, es).map(formatChange).join(", ");

    expect(text).toBe("Prioridad: Baja → Alta, Proyecto: — → Migración, Departamento: — → Soporte, Organización: — → (eliminado)");
    expect(text).not.toMatch(/[0-9A-HJKMNP-TV-Z]{26}/);
  });

  it("uses the labels captured at write time", () => {
    const metadata = {
      before: { categoryId: "c1" },
      after: { categoryId: "c2", tagIds: ["t1"] },
      beforeLabels: { categoryId: "Hardware" },
      afterLabels: { categoryId: "Software", tagIds: "urgent" },
    };
    expect(describeChanges(metadata, {}, en).map(formatChange)).toEqual(["Category: Hardware → Software", "Tags: — → urgent"]);
  });

  it("ignores unchanged fields and tag sets in another order", () => {
    const metadata = { before: { name: "a", tagIds: ["t1", "t2"] }, after: { name: "a", tagIds: ["t2", "t1"] } };
    expect(describeChanges(metadata, {}, en)).toEqual([]);
  });

  it("describes a single changed setting stored as plain values", () => {
    expect(describeChanges({ before: "en", after: "es" }, {}, en).map(formatChange)).toEqual(["en → es"]);
  });

  it("describes an analytics settings change with field names and yes/no", () => {
    const metadata = {
      before: { provider: null, serverUrl: null, siteId: null, useCookies: false, trackEvents: true },
      after: { provider: "matomo", serverUrl: "https://stats.example.org/", siteId: "3", useCookies: true, trackEvents: true },
    };
    expect(describeChanges(metadata, {}, es).map(formatChange)).toEqual([
      "Proveedor: — → matomo",
      "URL del servidor: — → https://stats.example.org/",
      "ID del sitio: — → 3",
      "Cookies: No → Sí",
    ]);
  });

  it("describes a workspace analytics change, including the share toggle", () => {
    const metadata = {
      before: { provider: null, serverUrl: null, siteId: null, useCookies: false, trackEvents: true, shareWithInstallation: true },
      after: { provider: "matomo", serverUrl: "https://matomo.acme.test/", siteId: "7", useCookies: false, trackEvents: true, shareWithInstallation: false },
    };
    expect(describeChanges(metadata, {}, en).map(formatChange)).toEqual([
      "Provider: — → matomo",
      "Server URL: — → https://matomo.acme.test/",
      "Site ID: — → 7",
      "Share usage: Yes → No",
    ]);
  });
});

describe("emailSummary", () => {
  const texts: Record<string, string> = {
    "auditLog.summary.to": "To",
    "auditLog.reason.no-email-service": "Not sent: no mail server configured",
    "auditLog.reason.send-failed": "The mail server refused or failed the send",
    "invitations.andMore": "and {count} more",
    "mailError.auth": "The server refused the username or password",
  };
  const tr = (key: string) => texts[key] ?? key;

  it("says who a sent email was for and which ticket it was about", () => {
    expect(emailSummary({ to: ["a@x.com"], ticketReference: "TK-000003", ticketName: "Printer broken", subject: "New ticket" }, false, tr))
      .toBe("To: a@x.com · TK-000003 Printer broken");
  });

  it("falls back to the subject when the email is not about a ticket", () => {
    expect(emailSummary({ to: ["a@x.com"], subject: "You've been invited to a workspace" }, false, tr))
      .toBe("To: a@x.com · You've been invited to a workspace");
  });

  it("adds why a failed email did not leave, with the server's words in plain language when they are recognised", () => {
    expect(emailSummary({ to: ["a@x.com", "b@x.com", "c@x.com"], ticketName: "Printer", reason: "send-failed", error: "Invalid login: 535" }, true, tr))
      .toBe("To: a@x.com, b@x.com and 1 more · Printer · The mail server refused or failed the send: The server refused the username or password");
    expect(emailSummary({ to: "a@x.com", reason: "send-failed", error: "Message rejected as spam" }, true, tr))
      .toBe("To: a@x.com · The mail server refused or failed the send: Message rejected as spam");
    expect(emailSummary({ to: "a@x.com", reason: "no-email-service" }, true, tr)).toBe("To: a@x.com · Not sent: no mail server configured");
  });
});

describe("metadataValueLabel", () => {
  const tr = (key: string) => (({ "enum.priority.medium": "Media", "enum.status.open": "Abierto", "enum.role.agent": "Agente" }) as Record<string, string>)[key] ?? key;

  it("shows priority, status and role in the reader's language, and other values as stored", () => {
    expect(metadataValueLabel("priority", "medium", tr)).toBe("Media");
    expect(metadataValueLabel("status", "open", tr)).toBe("Abierto");
    expect(metadataValueLabel("role", "agent", tr)).toBe("Agente");
    expect(metadataValueLabel("name", "medium", tr)).toBe("medium");
    expect(metadataValueLabel("behaviour", "open", tr)).toBe("Abierto");
  });

  it("names an email sent through the ticket's mailbox", () => {
    expect(metadataValueLabel("via", "mailbox", en)).toBe("This ticket's mailbox");
    expect(metadataValueLabel("via", "mailbox", es)).toBe("El buzón del ticket");
  });
});

describe("a mailbox's way of sending in a change", () => {
  it("reads as the option the settings show", () => {
    expect(fieldLabel("sendMode", en)).toBe("How replies are sent");
    expect(formatChangeValue("sendMode", "own-smtp", undefined, {}, en)).toBe("Its own server");
    expect(formatChangeValue("sendMode", "future-mode", undefined, {}, en)).toBe("future-mode");
  });
});

describe("ticketStatusName", () => {
  it("names a renamed status by its name and an unnamed one by its behaviour, translated", () => {
    expect(ticketStatusName("Awaiting deployment", "in-progress", es)).toBe("Awaiting deployment");
    expect(ticketStatusName(null, "open", es)).toBe("Abierto");
    expect(ticketStatusName(undefined, undefined, es)).toBeNull();
  });
});

describe("ticket status settings entries", () => {
  it("shows a palette colour by its name and an emptied built-in name as the standard one", () => {
    const changes = describeChanges({ behaviour: "open", before: { name: "Inbox", color: "blue" }, after: { name: null, color: "gray" } }, {}, es);
    expect(changes.map(formatChange)).toEqual(["Nombre: Inbox → Abierto", "Color: Azul → Gris"]);
  });

  it("keeps other colours as stored and empty values of other entries as a dash", () => {
    expect(formatChangeValue("color", "#ff0000", undefined, {}, en)).toBe("#ff0000");
    expect(describeChanges({ before: { name: "A" }, after: { name: null } }, {}, en).map(formatChange)).toEqual(["Name: A → —"]);
  });

  it("lists a new order by name, never by id", () => {
    expect(ticketStatusOrder([{ name: null, behaviour: "open" }, { name: "Deployed", behaviour: "resolved" }], es)).toBe("Abierto, Deployed");
    expect(metadataValueLabel("order", [{ name: "A", behaviour: "open" }], es)).toBe("A");
    expect(isTechnicalField("ids", [DEP, ORG])).toBe(true);
    expect(isTechnicalField("tags", ["vip"])).toBe(false);
  });
});

describe("Customer emails in the audit log", () => {
  it("lists the customer emails turned off by name, on tickets and on mailboxes", () => {
    const changes = describeChanges({ before: { muted: [] }, after: { muted: ["reply", "satisfaction-survey"] } }, {}, en);
    expect(changes.map(formatChange)).toEqual(["Customer emails off: — → Agent replies, Satisfaction survey"]);
    expect(formatChangeValue("customerNotices", { muted: "all" }, undefined, {}, es)).toBe("Todos");
    expect(fieldLabel("readFrom", en)).toBe("Read emails from");
    expect(fieldLabel("pausedAt", es)).toBe("Pausado el");
  });

  it("names where they were set, never the raw object", () => {
    expect(formatChangeValue("setBy", { by: "mailbox", label: "abuse@example.com", at: "x" }, undefined, {}, en)).toBe("Mailbox abuse@example.com");
    expect(formatChangeValue("setBy", { by: "rule", label: "Robots", at: "x" }, undefined, {}, es)).toBe("Regla «Robots»");
    expect(formatChangeValue("setBy", { by: "agent", label: "Ana", at: "x" }, undefined, {}, en)).toBe("Ana");
    expect(formatChangeValue("setBy", null, undefined, {}, en)).toBe("—");
    expect(metadataValueLabel("setBy", { by: "import", at: "x" }, en)).toBe("Import");
    expect(metadataValueLabel("notice", "reply", en)).toBe("Agent replies");
  });

  it("says a send was skipped because the ticket turned that customer email off, apart from a person opted out", () => {
    const line = emailSummary({ to: ["c@x.test"], reason: "customer-notice-muted", notice: "reply" }, true, en);
    expect(line).toContain("Not sent: this customer email is turned off on the ticket (Agent replies)");
    expect(emailSummary({ to: ["c@x.test"], reason: "recipient-opted-out" }, true, en)).toContain("this person does not receive emails");
  });

  it("fills in which customer email was turned off when the reason stands alone, as in the entry detail", () => {
    expect(emailReasonText({ reason: "customer-notice-muted", notice: "reply" }, en)).toBe("Not sent: this customer email is turned off on the ticket (Agent replies)");
    expect(emailReasonText({ reason: "customer-notice-muted", notice: "reply" }, es)).toBe("No enviado: este correo al cliente está desactivado en el ticket (Respuestas de los agentes)");
    expect(emailReasonText({ reason: "customer-notice-muted" }, en)).not.toContain("{notice}");
    expect(emailReasonText({ reason: "not-a-known-reason" }, en)).toBeNull();
    expect(emailReasonText({}, en)).toBeNull();
  });

  it("tells a send left out on purpose apart from one that failed", () => {
    expect(isSkippedEmailSend("email-send-failed", { reason: "customer-notice-muted" })).toBe(true);
    expect(isSkippedEmailSend("email-send-failed", { reason: "recipient-opted-out" })).toBe(true);
    expect(isSkippedEmailSend("email-send-failed", { reason: "recipient-domain-cannot-receive" })).toBe(true);
    // Real failures stay failures
    expect(isSkippedEmailSend("email-send-failed", { reason: "send-failed" })).toBe(false);
    expect(isSkippedEmailSend("email-send-failed", { reason: "no-email-service" })).toBe(false);
    expect(isSkippedEmailSend("email-send-failed", null)).toBe(false);
    expect(isSkippedEmailSend("email-sent", { reason: "customer-notice-muted" })).toBe(false);
  });

  it("labels a send left out on purpose as not sent, and keeps every other action label", () => {
    expect(en(actionLabelKey("email-send-failed", { reason: "customer-notice-muted" }))).toBe("Email Not Sent");
    expect(es(actionLabelKey("email-send-failed", { reason: "recipient-opted-out" }))).toBe("Correo no enviado");
    expect(en(actionLabelKey("email-send-failed", { reason: "send-failed" }))).toBe("Email Send Failed");
    expect(actionLabelKey("ticket-created", null)).toBe("auditLog.action.ticket-created");
  });

  it("has every new audit text in both languages", () => {
    for (const key of [
      "auditLog.action.ticket-customer-notices-changed",
      "auditLog.reason.customer-notice-muted",
      "auditLog.feed.customerNoticesChanged",
      "auditLog.field.muted",
      "auditLog.field.customerNotices",
      "auditLog.field.setBy",
      "auditLog.field.notice",
      "auditLog.field.readFrom",
      "auditLog.field.pausedAt",
    ]) {
      expect(en(key)).not.toBe(key);
      expect(es(key)).not.toBe(en(key));
    }
  });

  it("no longer calls the outbound for tickets without a mailbox the default sender", () => {
    expect(en("auditLog.action.email-sender-configured")).not.toMatch(/default sender/i);
    expect(es("auditLog.entity.email-sender")).not.toMatch(/remitente predeterminado/i);
  });
});

describe("a copy in Sent that could not be saved", () => {
  const metadata = { to: "ana@client.test", subject: "Re: Printer", reason: "sent-copy-failed", error: "NO [TRYCREATE] Mailbox does not exist" };

  it("is an email entry that says why, apart from a plain send", () => {
    expect(isEmailAction("email-sent-copy-failed")).toBe(true);
    expect(isEmailProblem("email-sent-copy-failed")).toBe(true);
    expect(isEmailProblem("email-send-failed")).toBe(true);
    expect(isEmailProblem("email-sent")).toBe(false);
  });

  it("names the IMAP server when the copy could not reach it", () => {
    expect(emailSummary({ ...metadata, error: "connect ECONNREFUSED 10.0.0.5:993" }, true, en)).toContain("Cannot reach the IMAP server");
  });

  it("reads who it was for, what it was about, that it was sent and the server's words", () => {
    expect(emailSummary(metadata, true, en)).toBe("To: ana@client.test · Re: Printer · Sent, but the copy could not be saved in the Sent folder: NO [TRYCREATE] Mailbox does not exist");
    expect(emailSummary(metadata, true, es)).toBe("Para: ana@client.test · Re: Printer · Enviado, pero no se pudo guardar la copia en Enviados: NO [TRYCREATE] Mailbox does not exist");
  });
});

describe("emailTemplateSummary", () => {
  it("names the email, the address and the languages a save changed", () => {
    const metadata = { kind: "received", address: "abuse@acme.com", changes: [{ lang: "en" }, { lang: "es" }] };
    expect(emailTemplateSummary("email-template-updated", metadata, es)).toBe("Confirmación de recibido — abuse@acme.com — EN, ES");
  });

  it("leaves out the address of a workspace-wide template", () => {
    expect(emailTemplateSummary("email-template-reset", { kind: "reply", address: null, changes: [{ lang: "en" }] }, en)).toBe("Agent reply — EN");
  });

  it("says whether an address's own texts were turned on or off", () => {
    expect(emailTemplateSummary("mailbox-own-templates-changed", { address: "abuse@acme.com", enabled: false }, en)).toBe("abuse@acme.com — Turned off");
    expect(emailTemplateSummary("mailbox-own-templates-changed", { address: "abuse@acme.com", enabled: true }, es)).toBe("abuse@acme.com — Activados");
  });

  it("names the test email and who it went to", () => {
    expect(emailTemplateSummary("email-template-test-sent", { kind: "satisfaction-survey", lang: "es", to: "me@acme.com", sent: true }, en))
      .toBe("Satisfaction survey — ES — To: me@acme.com");
  });

  it("says whose server a test went through and as whom", () => {
    expect(emailTemplateSummary("email-template-test-sent", { kind: "satisfaction-survey", lang: "es", to: "me@acme.com", sent: true, server: "workspace-sender", from: "Acme <help@acme.com>" }, en))
      .toBe("Satisfaction survey — ES — To: me@acme.com — The workspace sender's mail server — From: Acme <help@acme.com>");
  });

  it("says why a test did not leave, and names it not sent", () => {
    const noService = { kind: "satisfaction-survey", lang: "en", to: "me@acme.com", sent: false, server: "installation", reason: "no-email-service" };
    expect(emailTemplateSummary("email-template-test-sent", noService, en)).toContain("Not sent: no mail server configured");
    expect(actionLabelKey("email-template-test-sent", noService)).toBe("auditLog.action.email-template-test-not-sent");
    expect(actionLabelKey("email-template-test-sent", { sent: true })).toBe("auditLog.action.email-template-test-sent");
    const refused = { kind: "satisfaction-survey", lang: "en", to: "me@acme.com", sent: false, server: "address", from: "abuse@acme.com", error: "550 relay denied" };
    expect(emailTemplateSummary("email-template-test-sent", refused, es)).toContain("El servidor de correo de la dirección");
    expect(emailTemplateSummary("email-template-test-sent", refused, es)).toContain("550");
  });

  it("leaves other actions to the general summary", () => {
    expect(emailTemplateSummary("ticket-created", { kind: "received" }, en)).toBeNull();
  });
});

describe("email footer changes", () => {
  it("reads the opening hours per language instead of the stored object", () => {
    const metadata = {
      before: { phone: null, website: null, hours: {} },
      after: { phone: "+44 20 7946 0958", website: null, hours: { en: "Monday to Friday, 9:00 to 18:00", es: " " } },
    };
    expect(describeChanges(metadata, {}, es).map(formatChange)).toEqual([
      "Teléfono: — → +44 20 7946 0958",
      "Horario: — → EN: Monday to Friday, 9:00 to 18:00",
    ]);
  });
});

describe("ticketReferencesConvertedSummary", () => {
  it("says how many tickets were converted and to which format", () => {
    const metadata = { converted: 10, style: "sequential", prefix: "TK" };
    expect(ticketReferencesConvertedSummary("workspace-ticket-references-converted", metadata, en)).toBe("10 tickets → Sequential · TK");
    expect(ticketReferencesConvertedSummary("workspace-ticket-references-converted", { ...metadata, style: "random" }, es)).toBe("10 tickets → Aleatoria · TK");
  });

  it("leaves other entries, or one without a count, to the general summary", () => {
    expect(ticketReferencesConvertedSummary("workspace-ticket-reference-updated", { converted: 3 }, en)).toBeNull();
    expect(ticketReferencesConvertedSummary("workspace-ticket-references-converted", {}, en)).toBeNull();
  });
});

describe("matrixNoticeSummary", () => {
  const metadata = { kind: "comment", to: ["ana@client.test"], bot: "@bot:acme.test", ticketId: "T1", ticketReference: "TK-000003", ticketName: "Printer broken" };

  it("says whom a notice was for, what it told and of which ticket", () => {
    expect(matrixNoticeSummary("matrix-notice-sent", metadata, en)).toBe("To: ana@client.test · New comment · TK-000003 Printer broken");
    expect(matrixNoticeSummary("matrix-notice-sent", metadata, es)).toBe("Para: ana@client.test · Comentario nuevo · TK-000003 Printer broken");
    expect(matrixNoticeSummary("email-sent", metadata, en)).toBeNull();
  });

  it("says why one did not go out, with the server's words when there are any", () => {
    for (const reason of ["no-bot", "chat-paused", "rate-limited"]) {
      const why = en(`auditLog.reason.${reason}`);
      expect(why).toMatch(/^Not sent: /);
      expect(matrixNoticeSummary("matrix-notice-not-sent", { ...metadata, reason }, en)).toContain(why);
    }
    expect(matrixNoticeSummary("matrix-notice-not-sent", { ...metadata, reason: "matrix-send-failed", error: "Bad gateway" }, en))
      .toBe("To: ana@client.test · New comment · TK-000003 Printer broken · The Matrix server refused or failed the notice: Bad gateway");
  });

  it("reads an entry from before people were listed, and a kind it does not know", () => {
    expect(matrixNoticeSummary("matrix-notice-not-sent", { reason: "no-bot", kind: "payment-failed", recipients: 2 }, en))
      .toBe(`payment-failed · ${en("auditLog.reason.no-bot")}`);
  });
});
