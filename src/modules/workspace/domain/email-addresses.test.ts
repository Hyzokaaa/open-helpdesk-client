import { describe, expect, it } from "vitest";
import { translate, type TranslationKey } from "@modules/app/i18n/translations";
import { DEFAULT_POLL_INTERVAL, inboundAdvancedChanged, inboundAdvancedSummary, pollEveryText, pollTooFrequent, customersLine, joinList, mailboxSummaryBlocks, mailboxesUsingDefaultSender, outboundSendsNothing, usedByKey, noticeList, readFromLine, summaryReadInstant, summaryReplyFrom, aliasProblem, aliasesToSave, offersApplyToOpenTickets, pollIntervalToSend, savedPollInterval, defaultSenderFrom, defaultSenderView, fromPreviewOrEmpty, pollEvery, pollIntervalOptions, receiveState, replyState, sendsWithReceivingAccount, sentCopyFailure, sentCopyFailedLine, shortError, triggersSummaryLine, defaultSenderTone, SUMMARY_ONLY_UP_TO, senderEligibleMailboxes, senderMailboxLabel, initialSenderChoice, isWorkspaceSenderMailbox } from "./email-addresses";

const base = { address: "abuse@example.com", isActive: true, lastSyncAt: "2026-11-27T10:00:00Z" };

describe("pollEvery", () => {
  it("reads whole minutes as minutes and the rest as seconds", () => {
    expect(pollEvery(120)).toEqual({ unit: "minutes", n: 2 });
    expect(pollEvery(30)).toEqual({ unit: "seconds", n: 30 });
    expect(pollEvery(90)).toEqual({ unit: "seconds", n: 90 });
    expect(pollEvery(1800)).toEqual({ unit: "minutes", n: 30 });
  });

  it("falls back to the default of 5 minutes when nothing is saved", () => {
    expect(DEFAULT_POLL_INTERVAL).toBe(300);
    expect(pollEvery(null)).toEqual({ unit: "minutes", n: 5 });
    expect(pollEvery(0)).toEqual({ unit: "minutes", n: 5 });
  });

  it("offers the usual intervals and keeps a saved one outside them", () => {
    expect(pollIntervalOptions(300)).toEqual([30, 60, 120, 300, 600, 900, 1800]);
    expect(pollIntervalOptions(null)).toEqual([30, 60, 120, 300, 600, 900, 1800]);
    expect(pollIntervalOptions(45)).toEqual([30, 45, 60, 120, 300, 600, 900, 1800]);
    expect(pollIntervalOptions(3600)).toEqual([30, 60, 120, 300, 600, 900, 1800, 3600]);
  });

  it("warns about checking more often than every 2 minutes, also for a value saved before", () => {
    expect(pollTooFrequent(30)).toBe(true);
    expect(pollTooFrequent(60)).toBe(true);
    expect(pollTooFrequent(90)).toBe(true);
    expect(pollTooFrequent(120)).toBe(false);
    expect(pollTooFrequent(300)).toBe(false);
    expect(pollTooFrequent(null)).toBe(false);
    expect(pollTooFrequent(0)).toBe(false);
  });
});

describe("receiveState", () => {
  it("is paused, failing, checking or waiting, in that order", () => {
    expect(receiveState({ ...base, isActive: false, lastError: "x" })).toBe("paused");
    expect(receiveState({ ...base, lastError: "x" })).toBe("error");
    expect(receiveState(base)).toBe("checking");
    expect(receiveState({ ...base, lastSyncAt: null })).toBe("waiting");
  });
});

describe("replyState", () => {
  it("shows a failed send first", () => {
    expect(replyState({ ...base, sendMode: "own-smtp", lastSendError: "535" }, true)).toBe("failed");
  });

  it("ignores an old failure once it replies as the default sender", () => {
    expect(replyState({ ...base, sendMode: "workspace", lastSendError: "535" }, true)).toBe("defaultSender");
  });

  it("cannot send through the workspace server when there is none", () => {
    expect(replyState({ ...base, sendMode: "workspace-as-address" }, false)).toBe("noDefaultSender");
    expect(replyState({ ...base, sendMode: "workspace-as-address" }, true)).toBe("workspaceServer");
  });

  it("names its own server and the default sender", () => {
    expect(replyState({ ...base, sendMode: "own-smtp" }, false)).toBe("ownServer");
    expect(replyState({ ...base, sendMode: undefined }, false)).toBe("defaultSender");
  });

  it("tells the receiving account from one of its own", () => {
    expect(sendsWithReceivingAccount({ ...base, smtpUser: null, hasSmtpPassword: false })).toBe(true);
    expect(sendsWithReceivingAccount({ ...base, smtpUser: "relay@example.com", hasSmtpPassword: true })).toBe(false);
  });
});

describe("defaultSenderFrom", () => {
  it("is the name and From address, falling back to the login", () => {
    expect(defaultSenderFrom({ fromName: "Acme", fromEmail: "help@acme.example", smtpFrom: "login@acme.example" })).toBe("Acme <help@acme.example>");
    expect(defaultSenderFrom({ fromName: null, fromEmail: null, smtpFrom: "login@acme.example" })).toBe("login@acme.example");
    expect(defaultSenderFrom(null)).toBeNull();
  });
});

describe("fromPreviewOrEmpty", () => {
  it("shows what is typed so far", () => {
    expect(fromPreviewOrEmpty(" Acme ", "help@acme.example")).toBe("Acme <help@acme.example>");
    expect(fromPreviewOrEmpty("", "help@acme.example")).toBe("help@acme.example");
    expect(fromPreviewOrEmpty("Acme", " ")).toBe("Acme");
    expect(fromPreviewOrEmpty("", "")).toBe("");
  });
});

describe("defaultSenderView", () => {
  const own = { fromName: "Acme", fromEmail: "help@acme.example", smtpHost: "mail.acme.example" };

  it("is the workspace's own server when it has one", () => {
    expect(defaultSenderView(own, { emailConfigured: false })).toEqual({ kind: "own", from: "Acme <help@acme.example>", host: "mail.acme.example" });
  });

  it("is the installation's service, with its address when known", () => {
    expect(defaultSenderView(null, { emailConfigured: true, systemEmailFrom: "noreply@x.example" })).toEqual({ kind: "installation", from: "noreply@x.example" });
    expect(defaultSenderView(undefined, { emailConfigured: true })).toEqual({ kind: "installation", from: null });
  });

  it("is nobody when the installation has no email service, whatever address it names", () => {
    expect(defaultSenderView(null, { emailConfigured: false, systemEmailFrom: "noreply@x.example" })).toEqual({ kind: "none" });
  });
});

describe("aliasProblem", () => {
  it("says why an alias cannot be added", () => {
    expect(aliasProblem("not-an-address", "support@example.com", [])).toBe("invalid");
    expect(aliasProblem("a@", "support@example.com", [])).toBe("invalid");
    expect(aliasProblem("bad@x y", "support@example.com", [])).toBe("invalid");
    expect(aliasProblem(" Support@Example.com ", "support@example.com", [])).toBe("own");
    expect(aliasProblem("SALES@example.com", "support@example.com", ["sales@example.com"])).toBe("duplicate");
  });

  it("has nothing to say about an empty input or a new address", () => {
    expect(aliasProblem("  ", "support@example.com", [])).toBeNull();
    expect(aliasProblem("sales@example.com", "support@example.com", [])).toBeNull();
  });
});

describe("aliasesToSave", () => {
  it("takes the alias still typed when it is a new address, so a forgotten Add does not lose it", () => {
    expect(aliasesToSave(["a@example.com"], " Sales@Example.com ", "support@example.com")).toEqual(["a@example.com", "sales@example.com"]);
  });

  it("adds nothing for an empty, repeated, own or invalid text", () => {
    for (const typed of ["", "a@example.com", "support@example.com", "nope"]) {
      expect(aliasesToSave(["a@example.com"], typed, "support@example.com")).toEqual(["a@example.com"]);
    }
  });
});

describe("card summary lines", () => {
  it("says customers receive nothing when muted as a whole or kind by kind", () => {
    expect(customersLine({ customerNotices: { muted: "all" } })).toEqual({ kind: "nothing" });
    expect(customersLine({ customerNotices: { muted: ["received", "reply", "status-changed", "reopened", "satisfaction-survey"] } })).toEqual({ kind: "nothing" });
  });

  it("lists the kinds left out, in their order", () => {
    expect(customersLine({ customerNotices: { muted: ["satisfaction-survey"] } })).toEqual({ kind: "without", kinds: ["satisfaction-survey"] });
    expect(customersLine({ customerNotices: { muted: ["satisfaction-survey", "received"] } })).toEqual({ kind: "without", kinds: ["received", "satisfaction-survey"] });
  });

  it("has no line when everything is sent, also from an older server", () => {
    expect(customersLine({ customerNotices: { muted: [] } })).toBeNull();
    expect(customersLine({})).toBeNull();
  });

  it("shows the read-from moment only when one is set", () => {
    expect(readFromLine({ readFrom: "2026-11-28T09:15:00.000Z" })).toBe("2026-11-28T09:15:00.000Z");
    expect(readFromLine({ readFrom: null })).toBeNull();
    expect(readFromLine({})).toBeNull();
  });

  it("names the kinds left out in each language", () => {
    const en = (k: TranslationKey) => translate(k, "en");
    const es = (k: TranslationKey) => translate(k, "es");
    expect(en("emailAddresses.card.customersWithout").replace("{list}", noticeList(["satisfaction-survey"], en))).toBe("Customers: no survey");
    expect(es("emailAddresses.card.customersWithout").replace("{list}", noticeList(["satisfaction-survey"], es))).toBe("Clientes: sin encuesta");
    expect(noticeList(["satisfaction-survey", "received"], en)).toBe("confirmation and survey");
  });
});

describe("joinList", () => {
  it("joins with commas and the word for and", () => {
    expect(joinList([], " and ")).toBe("");
    expect(joinList(["a"], " and ")).toBe("a");
    expect(joinList(["a", "b", "c"], " y ")).toBe("a, b y c");
  });
});

describe("mailboxSummaryBlocks", () => {
  const en = (k: TranslationKey) => translate(k, "en");
  const es = (k: TranslationKey) => translate(k, "es");
  const fmt = (iso: string) => `<${iso}>`;
  const base = {
    address: "abuse@example.com",
    withAliases: false,
    readFrom: "now" as const,
    startPaused: false,
    customerNotices: { muted: "all" as const },
    replyFrom: "abuse@example.com",
  };

  it("says what it reads, where its emails come from and which events send one, one block each", () => {
    const sending = { ...base, customerNotices: { muted: [] } };
    expect(mailboxSummaryBlocks(sending, en, fmt)).toEqual({
      inbound: ["Reads the INBOX folder; emails addressed to abuse@example.com that arrive from now on become tickets."],
      outbound: ["Replies from abuse@example.com."],
      triggers: ["Sends customers every email."],
    });
    expect(mailboxSummaryBlocks(sending, es, fmt)).toEqual({
      inbound: ["Lee la carpeta INBOX; los correos dirigidos a abuse@example.com que lleguen a partir de ahora se convierten en tickets."],
      outbound: ["Responde desde abuse@example.com."],
      triggers: ["Envía a los clientes todos los correos."],
    });
  });

  it("names the aliases, a chosen date and a start paused, on the inbound block", () => {
    const { inbound } = mailboxSummaryBlocks({ ...base, withAliases: true, readFrom: "custom", readFromInstant: "2026-11-20T09:30:00.000Z", startPaused: true }, en, fmt);
    expect(inbound).toEqual([
      "Reads the INBOX folder; emails addressed to abuse@example.com or its aliases from <2026-11-20T09:30:00.000Z> on become tickets.",
      "It starts paused: nothing is read until you resume it. Replies on its tickets still go out from its address.",
    ]);
  });

  it("says a mailbox being edited is paused, and that it starts paused only when adding", () => {
    expect(mailboxSummaryBlocks({ ...base, isPaused: true }, en, fmt).inbound[1]).toBe("It is paused: nothing is read until you resume it. Replies on its tickets still go out from its address.");
    expect(mailboxSummaryBlocks({ ...base, isPaused: false }, en, fmt).inbound).toHaveLength(1);
  });

  it("reads a kept moment as its date, or as everything when there is none", () => {
    expect(mailboxSummaryBlocks({ ...base, readFrom: "keep", readFromInstant: "2026-11-01T00:00:00.000Z" }, en, fmt).inbound[0])
      .toBe("Reads the INBOX folder; emails addressed to abuse@example.com from <2026-11-01T00:00:00.000Z> on become tickets.");
    expect(mailboxSummaryBlocks({ ...base, readFrom: "keep", readFromInstant: null }, en, fmt).inbound[0])
      .toBe("Reads the INBOX folder; emails addressed to abuse@example.com become tickets, old ones included.");
  });

  it("says everything, and every customer email or all but some, on the triggers block", () => {
    const all = mailboxSummaryBlocks({ ...base, readFrom: "everything", customerNotices: { muted: [] } }, en, fmt);
    expect(all.inbound).toEqual(["Reads the INBOX folder; emails addressed to abuse@example.com become tickets, old ones included."]);
    expect(all.triggers).toEqual(["Sends customers every email."]);
    expect(mailboxSummaryBlocks({ ...base, customerNotices: { muted: ["received", "satisfaction-survey"] } }, en, fmt).triggers)
      .toEqual(["Sends customers everything but confirmation and survey."]);
  });

  it("says replies are not emailed when there is no outbound at all", () => {
    expect(mailboxSummaryBlocks({ ...base, customerNotices: { muted: [] }, replyFrom: null }, en, fmt).outbound).toEqual(["Replies are not emailed until a sender is set up."]);
  });

  it("says where replies come from on the outbound block, a complete connection adding nothing while it is used", () => {
    expect(mailboxSummaryBlocks({ ...base, customerNotices: { muted: [] }, outboundComplete: true }, en, fmt).outbound).toEqual(["Replies from abuse@example.com."]);
    expect(mailboxSummaryBlocks({ ...base, customerNotices: { muted: ["reply"] }, outboundComplete: true }, en, fmt).outbound).toEqual(["Replies from abuse@example.com."]);
  });

  it("says it sends nothing on Outbound and that no email is sent on Triggers, while nothing is sent", () => {
    expect(mailboxSummaryBlocks(base, en, fmt)).toEqual({
      inbound: ["Reads the INBOX folder; emails addressed to abuse@example.com that arrive from now on become tickets."],
      outbound: ["Sends nothing to customers"],
      triggers: ["No emails are sent"],
    });
    expect(mailboxSummaryBlocks(base, es, fmt).outbound).toEqual(["No envía nada a los clientes"]);
    expect(mailboxSummaryBlocks(base, es, fmt).triggers).toEqual(["No se envía ningún correo"]);
    // Every kind off one by one sends nothing too
    expect(mailboxSummaryBlocks({ ...base, customerNotices: { muted: ["received", "reply", "status-changed", "reopened", "satisfaction-survey"] } }, en, fmt).triggers).toEqual(["No emails are sent"]);
  });

  it("adds that a complete connection is kept but not used, only while nothing is sent", () => {
    expect(mailboxSummaryBlocks({ ...base, outboundComplete: true }, en, fmt).outbound).toEqual(["Sends nothing to customers", "Its outbound connection is saved but not used."]);
    expect(mailboxSummaryBlocks({ ...base, outboundComplete: true }, es, fmt).outbound).toEqual(["No envía nada a los clientes", "Su conexión de salida queda guardada pero no se usa."]);
    expect(mailboxSummaryBlocks({ ...base, outboundComplete: false }, en, fmt).outbound).toEqual(["Sends nothing to customers"]);
  });

  it("adds the copy saved in Sent after where replies come from, with its folder or detected", () => {
    const sending = { ...base, customerNotices: { muted: [] } };
    expect(mailboxSummaryBlocks({ ...sending, sentCopy: { folder: "Sent Items" } }, en, fmt).outbound)
      .toEqual(["Replies from abuse@example.com.", "Saves a copy in Sent (Sent Items)."]);
    expect(mailboxSummaryBlocks({ ...sending, sentCopy: { folder: null } }, en, fmt).outbound)
      .toEqual(["Replies from abuse@example.com.", "Saves a copy in Sent (detected automatically)."]);
    expect(mailboxSummaryBlocks({ ...sending, sentCopy: { folder: "Enviados" } }, es, fmt).outbound)
      .toEqual(["Responde desde abuse@example.com.", "Guarda una copia en Enviados (Enviados)."]);
    expect(mailboxSummaryBlocks({ ...sending, sentCopy: { folder: null } }, es, fmt).outbound)
      .toEqual(["Responde desde abuse@example.com.", "Guarda una copia en Enviados (detectada automáticamente)."]);
    expect(mailboxSummaryBlocks({ ...sending, sentCopy: null }, en, fmt).outbound).toEqual(["Replies from abuse@example.com."]);
  });

  it("never mentions a copy in Sent while nothing is sent", () => {
    expect(mailboxSummaryBlocks({ ...base, sentCopy: { folder: "Sent" } }, en, fmt).outbound).toEqual(["Sends nothing to customers"]);
  });

  it("asks for the date while From a date has none", () => {
    expect(mailboxSummaryBlocks({ ...base, readFrom: "custom", readFromInstant: null }, en, fmt).inbound[0]).toBe("Reads the INBOX folder; emails addressed to abuse@example.com from the date you choose on become tickets.");
  });
});

describe("sentCopyFailure and sentCopyFailedLine", () => {
  const en = (k: TranslationKey) => translate(k, "en");
  const es = (k: TranslationKey) => translate(k, "es");
  const failing = { ...base, sendMode: "own-smtp", saveSentCopy: true, customerNotices: { muted: [] }, lastSentCopyError: "No Sent folder found: choose one", lastSentCopyErrorAt: "2026-11-28T10:00:00Z" };

  it("shows the error while copies are saved and the mailbox sends as itself", () => {
    expect(sentCopyFailure(failing)).toBe("No Sent folder found: choose one");
    expect(sentCopyFailure({ ...failing, sendMode: "workspace-as-address" })).toBe("No Sent folder found: choose one");
    // An error it cannot explain is shown as it came, with no detail under it
    expect(sentCopyFailedLine(failing, en)).toEqual({ text: "Copy to Sent failed: No Sent folder found: choose one", detail: null });
    expect(sentCopyFailedLine(failing, es)).toEqual({ text: "La copia en Enviados falló: No Sent folder found: choose one", detail: null });
  });

  it("says a connection error in plain words, with the server's text as the detail", () => {
    const refused = { ...failing, lastSentCopyError: "connect ECONNREFUSED 127.0.0.1:1143" };
    expect(sentCopyFailedLine(refused, en)).toEqual({ text: "Copy to Sent failed: Cannot reach the IMAP server (127.0.0.1:1143)", detail: "connect ECONNREFUSED 127.0.0.1:1143" });
    expect(sentCopyFailedLine(refused, es)).toEqual({ text: "La copia en Enviados falló: No se puede conectar con el servidor IMAP (127.0.0.1:1143)", detail: "connect ECONNREFUSED 127.0.0.1:1143" });
  });

  it("says nothing without an error, with copies off, for the workspace sender or while nothing is sent", () => {
    expect(sentCopyFailure({ ...failing, lastSentCopyError: null })).toBeNull();
    expect(sentCopyFailure({ ...failing, lastSentCopyError: "" })).toBeNull();
    expect(sentCopyFailure({ ...failing, saveSentCopy: false })).toBeNull();
    expect(sentCopyFailure({ ...failing, saveSentCopy: undefined })).toBeNull();
    expect(sentCopyFailure({ ...failing, sendMode: "workspace" })).toBeNull();
    expect(sentCopyFailure({ ...failing, customerNotices: { muted: "all" } })).toBeNull();
    expect(sentCopyFailedLine({ ...failing, saveSentCopy: false }, en)).toBeNull();
  });

  it("cuts a long error at 100 characters", () => {
    const long = "x".repeat(101);
    expect(shortError("x".repeat(100))).toBe("x".repeat(100));
    expect(shortError(long)).toBe(`${"x".repeat(100)}…`);
    expect(sentCopyFailedLine({ ...failing, lastSentCopyError: long }, en)).toEqual({ text: `Copy to Sent failed: ${"x".repeat(100)}…`, detail: null });
  });
});

describe("Inbound's Advanced section", () => {
  const en = (k: TranslationKey) => translate(k, "en");
  const es = (k: TranslationKey) => translate(k, "es");
  const defaults = { imapFolder: "INBOX", pollInterval: 300, postProcessAction: "none" };

  it("is not changed with INBOX, every 5 minutes and do nothing, nor with the folder left empty", () => {
    expect(inboundAdvancedChanged(defaults)).toBe(false);
    expect(inboundAdvancedChanged({ ...defaults, imapFolder: "  " })).toBe(false);
    expect(inboundAdvancedChanged({ ...defaults, imapFolder: " INBOX " })).toBe(false);
  });

  it("is changed by any one of its values", () => {
    expect(inboundAdvancedChanged({ ...defaults, imapFolder: "Support" })).toBe(true);
    expect(inboundAdvancedChanged({ ...defaults, imapFolder: "inbox" })).toBe(true);
    expect(inboundAdvancedChanged({ ...defaults, pollInterval: 600 })).toBe(true);
    expect(inboundAdvancedChanged({ ...defaults, pollInterval: 299 })).toBe(true);
    expect(inboundAdvancedChanged({ ...defaults, postProcessAction: "mark-read" })).toBe(true);
    expect(inboundAdvancedChanged({ ...defaults, postProcessAction: "move" })).toBe(true);
  });

  it("sums itself up in one line while folded", () => {
    expect(inboundAdvancedSummary(defaults, en)).toBe("INBOX · every 5 minutes · Do nothing");
    expect(inboundAdvancedSummary(defaults, es)).toBe("INBOX · cada 5 minutos · No hacer nada");
    expect(inboundAdvancedSummary({ imapFolder: " Support ", pollInterval: 60, postProcessAction: "move" }, en)).toBe("Support · every 1 minute · Move to folder");
    expect(inboundAdvancedSummary({ imapFolder: "", pollInterval: 30, postProcessAction: "mark-read" }, en)).toBe("INBOX · every 30 seconds · Mark as read");
  });

  it("names an interval as Check every does", () => {
    expect(pollEveryText(30, en)).toBe("30 seconds");
    expect(pollEveryText(60, en)).toBe("1 minute");
    expect(pollEveryText(120, en)).toBe("2 minutes");
    expect(pollEveryText(90, en)).toBe("90 seconds");
    expect(pollEveryText(1800, es)).toBe("30 minutos");
  });
});

describe("summaryReadInstant", () => {
  const now = new Date(2026, 10, 28, 12, 0);

  it("names the date typed for From a date, while it is a valid past one", () => {
    expect(summaryReadInstant("custom", { date: "2026-11-20", time: "09:30" }, null, now)).toBe(new Date(2026, 10, 20, 9, 30).toISOString());
    expect(summaryReadInstant("custom", { date: "", time: "" }, "2026-11-01T00:00:00.000Z", now)).toBeNull();
    expect(summaryReadInstant("custom", { date: "2026-12-20", time: "09:30" }, null, now)).toBeNull();
  });

  it("names the saved moment when it is kept, and nothing for the options that say their own", () => {
    expect(summaryReadInstant("keep", { date: "", time: "" }, "2026-11-01T00:00:00.000Z", now)).toBe("2026-11-01T00:00:00.000Z");
    expect(summaryReadInstant("keep", { date: "", time: "" }, null, now)).toBeNull();
    expect(summaryReadInstant("now", { date: "", time: "" }, "2026-11-01T00:00:00.000Z", now)).toBeNull();
    expect(summaryReadInstant("everything", { date: "", time: "" }, "2026-11-01T00:00:00.000Z", now)).toBeNull();
  });
});

describe("summaryReplyFrom", () => {
  const sending = (sendMode: string, fromName = "") => ({ sendMode, fromName });

  it("is the mailbox itself, with its name, unless it replies through the outbound for tickets without a mailbox", () => {
    expect(summaryReplyFrom(sending("own-smtp", "Abuse desk"), "abuse@example.com", { kind: "none" }, "service")).toBe("Abuse desk <abuse@example.com>");
    expect(summaryReplyFrom(sending("workspace-as-address"), "abuse@example.com", { kind: "none" }, "service")).toBe("abuse@example.com");
  });

  it("is that outbound otherwise, the installation service, or nobody", () => {
    expect(summaryReplyFrom(sending("workspace"), "a@x.com", { kind: "own", from: "Help <help@x.com>", host: "smtp.x.com" }, "service")).toBe("Help <help@x.com>");
    expect(summaryReplyFrom(sending("workspace"), "a@x.com", { kind: "installation", from: null }, "service")).toBe("service");
    expect(summaryReplyFrom(sending("workspace"), "a@x.com", { kind: "none" }, "service")).toBeNull();
  });
});

describe("the workspace sender's card", () => {
  it("counts the mailboxes sending through it, as its sender or through its server", () => {
    expect(mailboxesUsingDefaultSender([{ sendMode: "own-smtp" }, { sendMode: "workspace" }, { sendMode: "workspace-as-address" }, { sendMode: null }])).toBe(3);
    expect(mailboxesUsingDefaultSender([])).toBe(0);
  });

  it("says it by number, in every language", () => {
    expect(usedByKey(0)).toBe("emailAddresses.default.usedByNone");
    expect(translate(usedByKey(1), "en")).toBe("1 mailbox replies through it");
    expect(translate(usedByKey(2), "en").replace("{n}", "2")).toBe("2 mailboxes reply through it");
    expect(translate(usedByKey(2), "es").replace("{n}", "2")).toBe("2 buzones responden a través de él");
  });
});

describe("outboundSendsNothing", () => {
  it("leads the Outbound half with sending nothing only when every customer email is off", () => {
    expect(outboundSendsNothing({ customerNotices: { muted: "all" } })).toBe(true);
    expect(outboundSendsNothing({ customerNotices: { muted: ["received"] } })).toBe(false);
    expect(outboundSendsNothing({ customerNotices: null })).toBe(false);
  });
});

describe("poll interval, boundaries", () => {
  it("offers 30 seconds to 30 minutes, with 5 minutes the default and among them", () => {
    const options = pollIntervalOptions(undefined);
    expect(options[0]).toBe(30);
    expect(options[options.length - 1]).toBe(1800);
    expect(options).toContain(DEFAULT_POLL_INTERVAL);
    expect(DEFAULT_POLL_INTERVAL).toBe(300);
  });

  it("keeps an old 10 second interval offered so the mailbox can be saved as it is", () => {
    expect(pollIntervalOptions(10)).toEqual([10, 30, 60, 120, 300, 600, 900, 1800]);
    expect(pollIntervalOptions(0)).toEqual([30, 60, 120, 300, 600, 900, 1800]);
    expect(pollIntervalOptions(-5)).toEqual([30, 60, 120, 300, 600, 900, 1800]);
  });

  it("shows the note at 119 seconds and not at 120", () => {
    expect(pollTooFrequent(119)).toBe(true);
    expect(pollTooFrequent(120)).toBe(false);
    expect(pollTooFrequent(10)).toBe(true);
    expect(pollTooFrequent(1)).toBe(true);
    expect(pollTooFrequent(-30)).toBe(false);
    expect(pollTooFrequent(undefined)).toBe(false);
    expect(pollTooFrequent(1800)).toBe(false);
  });

  it("names the default as 5 minutes and other values exactly", () => {
    expect(pollEvery(300)).toEqual({ unit: "minutes", n: 5 });
    expect(pollEvery(60)).toEqual({ unit: "minutes", n: 1 });
    expect(pollEvery(59)).toEqual({ unit: "seconds", n: 59 });
    expect(pollEvery(-1)).toEqual({ unit: "minutes", n: 5 });
  });
});

describe("cards of a mailbox that sends nothing", () => {
  const failing = { ...base, sendMode: "own-smtp", lastSendError: "535 auth failed", lastSendErrorAt: "2026-11-27T10:00:00Z" };

  it("leads with sending nothing even when its connection fails or is missing (the card then shows no warning)", () => {
    expect(replyState(failing, true)).toBe("failed");
    expect(outboundSendsNothing({ ...failing, customerNotices: { muted: "all" } })).toBe(true);
    expect(replyState({ ...base, sendMode: "workspace-as-address" }, false)).toBe("noDefaultSender");
    const viaWorkspace = { ...base, sendMode: "workspace-as-address", customerNotices: { muted: "all" as const } };
    expect(outboundSendsNothing(viaWorkspace)).toBe(true);
  });

  it("shows the connection state as usual while any customer email is sent", () => {
    expect(outboundSendsNothing({ ...failing, customerNotices: { muted: ["received", "reply", "status-changed", "reopened"] } })).toBe(false);
    expect(outboundSendsNothing({ ...failing, customerNotices: { muted: [] } })).toBe(false);
    expect(outboundSendsNothing({})).toBe(false);
  });

  it("says Sends nothing to customers in the card", () => {
    expect(translate("emailAddresses.tx.sendsNothing", "en")).toBe("Sends nothing to customers");
  });
});

describe("the workspace sender's usage count", () => {
  it("counts the default sender and the workspace server, not a mailbox's own server; an unknown mode is the default sender", () => {
    const mailboxes = [{ sendMode: "own-smtp" }, { sendMode: "own-smtp" }, { sendMode: "workspace" }, { sendMode: "carrier-pigeon" }];
    expect(mailboxesUsingDefaultSender(mailboxes)).toBe(2);
    expect(mailboxesUsingDefaultSender([{ sendMode: "own-smtp" }])).toBe(0);
    expect(mailboxesUsingDefaultSender([{ sendMode: "workspace-as-address" }])).toBe(1);
    const n = mailboxesUsingDefaultSender(mailboxes);
    expect(translate(usedByKey(n), "en").replace("{n}", String(n))).toBe("2 mailboxes reply through it");
    expect(translate(usedByKey(0), "en")).toBe("No mailbox replies through it");
    expect(usedByKey(1)).toBe("emailAddresses.default.usedByOne");
  });
});

describe("the poll interval sent when editing", () => {
  it("sends nothing when it is left as saved, also an old interval below today's limits", () => {
    expect(pollIntervalToSend(300, 300)).toEqual({});
    expect(pollIntervalToSend(10, 10)).toEqual({});
  });

  it("counts a mailbox saved without an interval as the default", () => {
    expect(savedPollInterval(null)).toBe(300);
    expect(savedPollInterval(undefined)).toBe(300);
    expect(savedPollInterval(0)).toBe(300);
    expect(pollIntervalToSend(300, null)).toEqual({});
    expect(pollIntervalToSend(60, null)).toEqual({ pollInterval: 60 });
  });

  it("sends a changed interval, the old one moved to an allowed one too", () => {
    expect(pollIntervalToSend(120, 300)).toEqual({ pollInterval: 120 });
    expect(pollIntervalToSend(30, 10)).toEqual({ pollInterval: 30 });
  });
});

describe("offering to apply customer emails to open tickets", () => {
  it("only when the customer emails changed and the mailbox has open tickets", () => {
    expect(offersApplyToOpenTickets(true, 1)).toBe(true);
    expect(offersApplyToOpenTickets(true, 0)).toBe(false);
    expect(offersApplyToOpenTickets(true, undefined)).toBe(false);
    expect(offersApplyToOpenTickets(true, null)).toBe(false);
    expect(offersApplyToOpenTickets(false, 12)).toBe(false);
  });
});

describe("the review names the folder it reads and the address filter, as the card does", () => {
  const en = (k: TranslationKey) => translate(k, "en");
  const es = (k: TranslationKey) => translate(k, "es");
  const fmt = (iso: string) => `<${iso}>`;
  const base = { address: "abuse@example.com", withAliases: false, readFrom: "everything" as const, startPaused: false, customerNotices: { muted: [] }, replyFrom: "abuse@example.com" };

  it("says the folder chosen, INBOX when it is empty or missing", () => {
    expect(mailboxSummaryBlocks({ ...base, folder: "Support" }, en, fmt).inbound[0]).toBe("Reads the Support folder; emails addressed to abuse@example.com become tickets, old ones included.");
    expect(mailboxSummaryBlocks({ ...base, folder: "  " }, en, fmt).inbound[0]).toBe("Reads the INBOX folder; emails addressed to abuse@example.com become tickets, old ones included.");
    expect(mailboxSummaryBlocks({ ...base, folder: "Support" }, es, fmt).inbound[0]).toBe("Lee la carpeta Support; los correos dirigidos a abuse@example.com se convierten en tickets, también los antiguos.");
  });

  it("names the aliases with or, in each language", () => {
    expect(mailboxSummaryBlocks({ ...base, withAliases: true }, en, fmt).inbound[0]).toBe("Reads the INBOX folder; emails addressed to abuse@example.com or its aliases become tickets, old ones included.");
    expect(mailboxSummaryBlocks({ ...base, withAliases: true }, es, fmt).inbound[0]).toBe("Lee la carpeta INBOX; los correos dirigidos a abuse@example.com o sus alias se convierten en tickets, también los antiguos.");
  });

  it("follows the moment chosen, never saying the opposite of it", () => {
    expect(mailboxSummaryBlocks({ ...base, readFrom: "today" }, en, fmt).inbound[0]).toBe("Reads the INBOX folder; emails addressed to abuse@example.com from today at 00:00 on become tickets.");
    expect(mailboxSummaryBlocks({ ...base, readFrom: "last-7-days" }, en, fmt).inbound[0]).toBe("Reads the INBOX folder; emails addressed to abuse@example.com from the last 7 days, and new ones, become tickets.");
    expect(mailboxSummaryBlocks({ ...base, readFrom: "last-30-days" }, es, fmt).inbound[0]).toBe("Lee la carpeta INBOX; los correos dirigidos a abuse@example.com de los últimos 30 días y los nuevos se convierten en tickets.");
    expect(mailboxSummaryBlocks({ ...base, readFrom: "custom", readFromInstant: "2026-11-20T09:30:00.000Z" }, es, fmt).inbound[0]).toBe("Lee la carpeta INBOX; los correos dirigidos a abuse@example.com desde el <2026-11-20T09:30:00.000Z> se convierten en tickets.");
  });
});

describe("triggersSummaryLine", () => {
  it("says every email when nothing is left out", () => {
    expect(triggersSummaryLine({ muted: [] })).toEqual({ kind: "everything" });
  });

  it("lists what is left out while three or more kinds are sent", () => {
    expect(SUMMARY_ONLY_UP_TO).toBe(2);
    expect(triggersSummaryLine({ muted: ["satisfaction-survey"] })).toEqual({ kind: "without", kinds: ["satisfaction-survey"] });
    expect(triggersSummaryLine({ muted: ["satisfaction-survey", "received"] })).toEqual({ kind: "without", kinds: ["received", "satisfaction-survey"] });
  });

  it("lists what is sent, in their order, when two kinds or fewer are", () => {
    expect(triggersSummaryLine({ muted: ["received", "status-changed", "reopened"] })).toEqual({ kind: "only", kinds: ["reply", "satisfaction-survey"] });
    expect(triggersSummaryLine({ muted: ["received", "status-changed", "reopened", "satisfaction-survey"] })).toEqual({ kind: "only", kinds: ["reply"] });
  });
});

describe("the review's Triggers block with few kinds sent", () => {
  const en = (k: TranslationKey) => translate(k, "en");
  const es = (k: TranslationKey) => translate(k, "es");
  const fmt = (iso: string) => iso;
  const base = { address: "abuse@example.com", withAliases: false, readFrom: "now" as const, startPaused: false, replyFrom: "abuse@example.com" };

  it("says only what is sent, never everything but four of five", () => {
    const onlyReply = { ...base, customerNotices: { muted: ["received" as const, "status-changed" as const, "reopened" as const, "satisfaction-survey" as const] } };
    expect(mailboxSummaryBlocks(onlyReply, en, fmt).triggers).toEqual(["Emails customers only when: the team replies."]);
    expect(mailboxSummaryBlocks(onlyReply, es, fmt).triggers).toEqual(["Solo envía a los clientes: respuestas del equipo."]);
  });

  it("joins two kinds with the language's and", () => {
    const two = { ...base, customerNotices: { muted: ["status-changed" as const, "reopened" as const, "satisfaction-survey" as const] } };
    expect(mailboxSummaryBlocks(two, en, fmt).triggers).toEqual(["Emails customers only when: a ticket is created and the team replies."]);
    expect(mailboxSummaryBlocks(two, es, fmt).triggers).toEqual(["Solo envía a los clientes: confirmación de recibido y respuestas del equipo."]);
  });
});

describe("defaultSenderTone", () => {
  it("is green only with a server of its own, neutral with the installation's service, amber with nothing", () => {
    expect(defaultSenderTone({ kind: "own", from: "a@b.c", host: "smtp.b.c" })).toBe("ok");
    expect(defaultSenderTone({ kind: "installation", from: null })).toBe("neutral");
    expect(defaultSenderTone({ kind: "none" })).toBe("warning");
  });
});

describe("the workspace sender as one of the mailboxes", () => {
  const own = { id: "mb-1", address: "support@acme.example", fromName: "Acme Support", sendMode: "own-smtp", smtpHost: "smtp.acme.example", smtpPort: 587 };
  const through = { id: "mb-2", address: "sales@acme.example", fromName: null, sendMode: "workspace", smtpHost: null, smtpPort: null };
  const asAddress = { id: "mb-3", address: "billing@acme.example", sendMode: "workspace-as-address", smtpHost: "smtp.acme.example", smtpPort: 587 };
  const noServer = { id: "mb-4", address: "abuse@acme.example", sendMode: "own-smtp", smtpHost: " ", smtpPort: 587 };

  it("offers only the mailboxes that send with their own server", () => {
    expect(senderEligibleMailboxes([own, through, asAddress, noServer]).map((m) => m.id)).toEqual(["mb-1"]);
    expect(senderEligibleMailboxes([through])).toEqual([]);
  });

  it("names a mailbox by its name and address, or the address alone", () => {
    expect(senderMailboxLabel(own)).toBe("Acme Support <support@acme.example>");
    expect(senderMailboxLabel(through)).toBe("sales@acme.example");
  });

  it("opens on the first mailbox for a new sender, and on a server of its own when there is none to choose", () => {
    expect(initialSenderChoice(null, [own])).toEqual({ source: "mailbox", mailboxId: "mb-1" });
    expect(initialSenderChoice(null, [])).toEqual({ source: "own", mailboxId: null });
  });

  it("opens as saved: the linked mailbox, or the server of its own", () => {
    const second = { ...own, id: "mb-5" };
    expect(initialSenderChoice({ mailboxId: "mb-5", smtpHost: "" }, [own, second])).toEqual({ source: "mailbox", mailboxId: "mb-5" });
    expect(initialSenderChoice({ mailboxId: null, smtpHost: "relay.example" }, [own])).toEqual({ source: "own", mailboxId: "mb-1" });
  });

  it("knows which mailbox is the sender", () => {
    expect(isWorkspaceSenderMailbox({ mailboxId: "mb-1" }, "mb-1")).toBe(true);
    expect(isWorkspaceSenderMailbox({ mailboxId: "mb-1" }, "mb-2")).toBe(false);
    expect(isWorkspaceSenderMailbox({ mailboxId: null }, "mb-1")).toBe(false);
    expect(isWorkspaceSenderMailbox(null, "mb-1")).toBe(false);
  });

  it("is seen as the mailbox's name and address, through its server", () => {
    const linked = { smtpHost: "", smtpFrom: "support@acme.example", mailbox: { address: "support@acme.example", fromName: "Acme Support", smtpHost: "smtp.acme.example" } };
    expect(defaultSenderView(linked, { emailConfigured: true })).toEqual({ kind: "own", from: "Acme Support <support@acme.example>", host: "smtp.acme.example", mailbox: "support@acme.example" });
    expect(defaultSenderTone(defaultSenderView(linked, { emailConfigured: false }))).toBe("ok");
  });

  it("leaves it to the installation when it has no server (its mailbox is gone)", () => {
    const broken = { smtpHost: "", smtpFrom: "support@acme.example", mailbox: null };
    expect(defaultSenderView(broken, { emailConfigured: true })).toEqual({ kind: "installation", from: null });
    expect(defaultSenderView(broken, { emailConfigured: false })).toEqual({ kind: "none" });
  });
});
