import { describe, expect, it } from "vitest";
import {
  defaultSaveSentCopy,
  providerSavesSent,
  sentCopyOffered,
  sentCopyPlan,
  sentCopySummary,
  sentFolderOptions,
  sentFolderProblem,
  showsProviderNote,
  type SentCopyForm,
} from "./mailbox-sent-copy";

const PROVIDERS = [
  "smtp.gmail.com",
  "smtp.googlemail.com",
  "smtp.office365.com",
  "outlook.office365.com",
  "smtp-mail.outlook.com",
  "smtp.live.com",
  "smtp.mail.yahoo.com",
  "smtp.zoho.com",
  "smtp.zoho.eu",
  "smtp.zoho.in",
  "smtp.zoho.com.au",
  "smtppro.zoho.com",
  "smtppro.zoho.eu",
  "smtppro.zoho.com.au",
];

describe("providerSavesSent", () => {
  it.each(PROVIDERS)("knows %s", (host) => {
    expect(providerSavesSent(host)).toBe(true);
  });

  it("ignores case, stray spaces and a trailing dot", () => {
    expect(providerSavesSent("SMTP.GMAIL.COM")).toBe(true);
    expect(providerSavesSent("  Smtp.Office365.Com ")).toBe(true);
    expect(providerSavesSent("SMTP.ZOHO.EU")).toBe(true);
    expect(providerSavesSent("smtp.gmail.com.")).toBe(true);
  });

  it("takes any subdomain of gmail.com, but not gmail.com itself nor look-alikes", () => {
    expect(providerSavesSent("aspmx.l.gmail.com")).toBe(true);
    expect(providerSavesSent("relay.gmail.com")).toBe(true);
    expect(providerSavesSent("gmail.com")).toBe(false);
    expect(providerSavesSent("smtp.notgmail.com")).toBe(false);
    expect(providerSavesSent("smtp.gmail.com.evil.net")).toBe(false);
  });

  it("matches the other hosts exactly: a subdomain or a prefix is another server", () => {
    expect(providerSavesSent("eu.smtp.office365.com")).toBe(false);
    expect(providerSavesSent("office365.com")).toBe(false);
    expect(providerSavesSent("smtp.mail.yahoo.co.jp")).toBe(false);
    expect(providerSavesSent("mail.smtp.live.com")).toBe(false);
    expect(providerSavesSent("smtp.zoho")).toBe(false);
    expect(providerSavesSent("smtp.zoho.example.co.uk")).toBe(false);
    expect(providerSavesSent("mx.zoho.com")).toBe(false);
  });

  it("knows nothing of an empty or missing host", () => {
    expect(providerSavesSent(null)).toBe(false);
    expect(providerSavesSent(undefined)).toBe(false);
    expect(providerSavesSent("")).toBe(false);
    expect(providerSavesSent("   ")).toBe(false);
    expect(providerSavesSent("mail.example.com")).toBe(false);
  });
});

describe("defaultSaveSentCopy", () => {
  it("is on through the workspace server, whatever the host", () => {
    expect(defaultSaveSentCopy("workspace-as-address", null)).toBe(true);
    expect(defaultSaveSentCopy("workspace-as-address", "smtp.gmail.com")).toBe(true);
  });

  it("is on with its own server, unless the provider already saves the copy", () => {
    expect(defaultSaveSentCopy("own-smtp", "mail.example.com")).toBe(true);
    expect(defaultSaveSentCopy("own-smtp", null)).toBe(true);
    expect(defaultSaveSentCopy("own-smtp", "")).toBe(true);
    for (const host of PROVIDERS) expect(defaultSaveSentCopy("own-smtp", host)).toBe(false);
    expect(defaultSaveSentCopy("own-smtp", "SMTP.GMAIL.COM")).toBe(false);
  });

  it("is off for the workspace sender and for a mode it does not know (read as the workspace sender)", () => {
    expect(defaultSaveSentCopy("workspace", "mail.example.com")).toBe(false);
    expect(defaultSaveSentCopy(null, null)).toBe(false);
    expect(defaultSaveSentCopy("something-new", "mail.example.com")).toBe(false);
  });
});

describe("sentCopyOffered", () => {
  it("is offered while it sends as the mailbox", () => {
    expect(sentCopyOffered("own-smtp", false)).toBe(true);
    expect(sentCopyOffered("workspace-as-address", false)).toBe(true);
  });

  it("is not offered for the workspace sender nor while nothing is sent", () => {
    expect(sentCopyOffered("workspace", false)).toBe(false);
    expect(sentCopyOffered(undefined, false)).toBe(false);
    expect(sentCopyOffered("own-smtp", true)).toBe(false);
    expect(sentCopyOffered("workspace-as-address", true)).toBe(false);
    expect(sentCopyOffered("workspace", true)).toBe(false);
  });
});

describe("showsProviderNote", () => {
  it("explains a known provider with its own server only", () => {
    expect(showsProviderNote("own-smtp", "smtp.gmail.com")).toBe(true);
    expect(showsProviderNote("own-smtp", "mail.example.com")).toBe(false);
    expect(showsProviderNote("workspace-as-address", "smtp.gmail.com")).toBe(false);
    expect(showsProviderNote("workspace", "smtp.gmail.com")).toBe(false);
  });
});

describe("sentFolderProblem", () => {
  it("refuses the folder the mailbox reads, whatever the case", () => {
    expect(sentFolderProblem("Tickets", "Tickets")).toBe("sameAsRead");
    expect(sentFolderProblem("tickets", "TICKETS")).toBe("sameAsRead");
    expect(sentFolderProblem("Inbox", "INBOX")).toBe("sameAsRead");
  });

  it("reads an empty or missing read folder as INBOX", () => {
    expect(sentFolderProblem("inbox", "")).toBe("sameAsRead");
    expect(sentFolderProblem("INBOX", null)).toBe("sameAsRead");
    expect(sentFolderProblem("INBOX", "  ")).toBe("sameAsRead");
  });

  it("takes any other folder, and detecting automatically", () => {
    expect(sentFolderProblem("Sent", "INBOX")).toBeNull();
    expect(sentFolderProblem("INBOX.Sent", "INBOX")).toBeNull();
    expect(sentFolderProblem("Sent", "")).toBeNull();
    expect(sentFolderProblem(null, "INBOX")).toBeNull();
    expect(sentFolderProblem("", "INBOX")).toBeNull();
    expect(sentFolderProblem("  ", "INBOX")).toBeNull();
  });
});

describe("sentCopyPlan", () => {
  const on: SentCopyForm = { saveSentCopy: true, sentFolder: null, imapFolder: "INBOX" };
  const off: SentCopyForm = { saveSentCopy: false, sentFolder: null, imapFolder: "INBOX" };

  it("sends nothing and blocks nothing while not offered", () => {
    expect(sentCopyPlan(null, { ...on, sentFolder: "INBOX" }, { offered: false })).toEqual({ patch: {}, problem: null });
    expect(sentCopyPlan({ saveSentCopy: false }, on, { offered: false })).toEqual({ patch: {}, problem: null });
  });

  it("states it on a new mailbox, the folder only while on", () => {
    expect(sentCopyPlan(null, on, { offered: true })).toEqual({ patch: { saveSentCopy: true, sentFolder: null }, problem: null });
    expect(sentCopyPlan(null, { ...on, sentFolder: "Sent" }, { offered: true })).toEqual({ patch: { saveSentCopy: true, sentFolder: "Sent" }, problem: null });
    expect(sentCopyPlan(null, { ...off, sentFolder: "Sent" }, { offered: true })).toEqual({ patch: { saveSentCopy: false }, problem: null });
  });

  it("sends only what changed on an existing mailbox", () => {
    expect(sentCopyPlan({ saveSentCopy: true, sentFolder: "Sent" }, { ...on, sentFolder: "Sent" }, { offered: true }).patch).toEqual({});
    expect(sentCopyPlan({ saveSentCopy: false, sentFolder: null }, on, { offered: true }).patch).toEqual({ saveSentCopy: true });
    expect(sentCopyPlan({ saveSentCopy: true, sentFolder: null }, { ...on, sentFolder: "Sent" }, { offered: true }).patch).toEqual({ sentFolder: "Sent" });
    expect(sentCopyPlan({ saveSentCopy: true, sentFolder: "Sent" }, on, { offered: true }).patch).toEqual({ sentFolder: null });
    expect(sentCopyPlan({ saveSentCopy: true, sentFolder: "Sent" }, off, { offered: true }).patch).toEqual({ saveSentCopy: false });
  });

  it("reads a server that says nothing as off and detecting", () => {
    expect(sentCopyPlan({}, off, { offered: true }).patch).toEqual({});
    expect(sentCopyPlan({}, on, { offered: true }).patch).toEqual({ saveSentCopy: true });
  });

  it("blocks the read folder only while copies are saved", () => {
    expect(sentCopyPlan(null, { ...on, sentFolder: "inbox" }, { offered: true }).problem).toBe("sameAsRead");
    expect(sentCopyPlan({ saveSentCopy: true, sentFolder: "Tickets" }, { ...on, sentFolder: "Tickets", imapFolder: "tickets" }, { offered: true }).problem).toBe("sameAsRead");
    expect(sentCopyPlan(null, { ...off, sentFolder: "INBOX" }, { offered: true }).problem).toBeNull();
  });
});

describe("sentFolderOptions", () => {
  it("lists the tested folders, and a chosen one missing from them first", () => {
    expect(sentFolderOptions(["INBOX", "Sent"], null)).toEqual(["INBOX", "Sent"]);
    expect(sentFolderOptions(["INBOX", "Sent"], "Sent")).toEqual(["INBOX", "Sent"]);
    expect(sentFolderOptions([], "Enviados")).toEqual(["Enviados"]);
    expect(sentFolderOptions(["INBOX"], "Enviados")).toEqual(["Enviados", "INBOX"]);
    expect(sentFolderOptions([], null)).toEqual([]);
  });
});

describe("sentCopySummary", () => {
  it("names the folder, or detection, only while offered and on", () => {
    expect(sentCopySummary(true, true, "Sent")).toEqual({ folder: "Sent" });
    expect(sentCopySummary(true, true, null)).toEqual({ folder: null });
    expect(sentCopySummary(true, false, "Sent")).toBeNull();
    expect(sentCopySummary(false, true, "Sent")).toBeNull();
  });
});
