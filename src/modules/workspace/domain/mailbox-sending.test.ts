import { describe, expect, it } from "vitest";
import {
  sendsAsOtherAddress,
  sendingProblems,
  modesLockedBySender,
  sendTestRequired,
  unavailableSendModes,
  buildSendingPatch,
  buildTestSenderBody,
  changeSmtpHost,
  completeOwnOutbound,
  fromPreview,
  imapPasswordReusable,
  initialSendingForm,
  normalizeMuted,
  outboundPlan,
  outboundOffNote,
  rememberedList,
  sendingBlocker,
  sendingFormChanged,
  sendModeOf,
  sendsAsItself,
  smtpPasswordSource,
  switchSending,
  usesSameAccount,
  type SavedSending,
  type SendingForm,
} from "./mailbox-sending";
import { withNotice } from "@modules/shared/domain/customer-notices";

const imap = { host: "mail.example.com", user: "abuse@example.com" };

/** Sends with its own server, signing in with the receiving account. */
const savedSame: SavedSending = {
  sendMode: "own-smtp", smtpHost: "mail.example.com", smtpPort: 587, smtpUser: null, hasSmtpPassword: false,
  smtpEncryption: "tls", fromName: "Abuse desk", imapHost: imap.host, imapUser: imap.user,
};

/** Sends with its own server and an account of its own. */
const savedOwnAccount: SavedSending = {
  ...savedSame, smtpHost: "smtp.example.com", smtpUser: "relay@example.com", hasSmtpPassword: true,
};

const savedDefault: SavedSending = { sendMode: "workspace", hasSmtpPassword: false, imapHost: imap.host, imapUser: imap.user };

const form = (saved: SavedSending | null, changes: Partial<SendingForm> = {}): SendingForm => ({ ...initialSendingForm(saved, imap), ...changes });

describe("modes", () => {
  it("reads an unknown or missing mode as the default sender", () => {
    expect(sendModeOf(undefined)).toBe("workspace");
    expect(sendModeOf("carrier-pigeon")).toBe("workspace");
    expect(sendModeOf("own-smtp")).toBe("own-smtp");
  });

  it("sends as itself unless it uses the default sender", () => {
    expect(sendsAsItself("workspace")).toBe(false);
    expect(sendsAsItself("workspace-as-address")).toBe(false);
    expect(sendsAsItself("own-smtp")).toBe(true);
  });
});

describe("imapPasswordReusable", () => {
  it("is the same server whatever the case and spaces", () => {
    expect(imapPasswordReusable(" Mail.Example.com ", "mail.example.com")).toBe(true);
  });

  it("is not another server, nor an empty one", () => {
    expect(imapPasswordReusable("smtp.example.com", "imap.example.com")).toBe(false);
    expect(imapPasswordReusable("", "")).toBe(false);
  });
});

describe("fromPreview", () => {
  it("puts the name before the address, or shows the bare address", () => {
    expect(fromPreview(" Abuse desk ", "abuse@example.com")).toBe("Abuse desk <abuse@example.com>");
    expect(fromPreview("", "abuse@example.com")).toBe("abuse@example.com");
  });
});

describe("initialSendingForm", () => {
  it("opens a new address on its own server with the receiving account, on the incoming server and 587", () => {
    expect(initialSendingForm(null, imap)).toMatchObject({ sendMode: "own-smtp", sameAccount: true, smtpHost: "mail.example.com", smtpPort: "587" });
  });

  it("opens an existing address on the mode it saved", () => {
    expect(initialSendingForm(savedDefault, imap).sendMode).toBe("workspace");
    expect(initialSendingForm({ ...savedDefault, sendMode: "own-smtp", smtpHost: "smtp.example.com", smtpPort: 465 }, imap).sendMode).toBe("own-smtp");
  });

  it("ticks the receiving account only when no account of its own was saved", () => {
    expect(usesSameAccount(savedSame)).toBe(true);
    expect(usesSameAccount({ ...savedSame, smtpUser: "ABUSE@example.com" })).toBe(true);
    expect(usesSameAccount(savedOwnAccount)).toBe(false);
    expect(initialSendingForm(savedOwnAccount, imap)).toMatchObject({ sameAccount: false, smtpUser: "relay@example.com", smtpHost: "smtp.example.com" });
  });
});

describe("sendingFormChanged", () => {
  const opened = () => initialSendingForm(savedSame, imap);
  it("is unchanged as it opens", () => {
    expect(sendingFormChanged(opened(), opened())).toBe(false);
  });
  it("counts unticking the receiving account with nothing typed yet, which sends nothing", () => {
    const form = { ...opened(), sameAccount: false };
    expect(buildSendingPatch(savedSame, form)).toEqual({});
    expect(sendingFormChanged(opened(), form)).toBe(true);
  });
  it("is unchanged again once it is ticked back", () => {
    expect(sendingFormChanged(opened(), { ...opened(), sameAccount: false, smtpUser: "" })).toBe(true);
    expect(sendingFormChanged(opened(), { ...opened(), sameAccount: true })).toBe(false);
  });
  it("ignores the IMAP account it follows: that change belongs to Inbound", () => {
    expect(sendingFormChanged(opened(), { ...opened(), imapHost: "other.example.com", imapUser: "x" })).toBe(false);
  });
  it("counts every field shown", () => {
    for (const change of [{ smtpPort: "465" }, { smtpEncryption: "none" }, { smtpUser: "u" }, { smtpPass: "p" }, { fromName: "Desk" }, { replyFromAlias: false }, { sendMode: "workspace" as const }, { smtpHost: "smtp.other" }]) {
      expect(sendingFormChanged(opened(), { ...opened(), ...change })).toBe(true);
    }
  });
});

describe("smtpPasswordSource", () => {
  it("is the receiving account's on the same server only", () => {
    expect(smtpPasswordSource(savedSame, form(savedSame))).toBe("imap");
    expect(smtpPasswordSource(savedSame, form(savedSame, { smtpHost: "smtp.other.com" }))).toBe("missing");
  });

  it("keeps the saved one while server and user stay, else asks for it", () => {
    expect(smtpPasswordSource(savedOwnAccount, form(savedOwnAccount))).toBe("saved");
    expect(smtpPasswordSource(savedOwnAccount, form(savedOwnAccount, { smtpUser: "other@example.com" }))).toBe("missing");
    expect(smtpPasswordSource(savedOwnAccount, form(savedOwnAccount, { smtpHost: "smtp2.example.com" }))).toBe("missing");
    expect(smtpPasswordSource({ ...savedOwnAccount, smtpPasswordUnreadable: true }, form(savedOwnAccount))).toBe("missing");
    expect(smtpPasswordSource(savedOwnAccount, form(savedOwnAccount, { smtpPass: "x" }))).toBe("typed");
  });
});

describe("sending as another address", () => {
  it("sends only the address it changed to, lower-cased; emptying it sends null", () => {
    expect(buildSendingPatch(savedOwnAccount, form(savedOwnAccount, { fromAddress: " NoReply@Example.com " })).fromAddress).toBe("noreply@example.com");
    expect(buildSendingPatch({ ...savedOwnAccount, fromAddress: "noreply@example.com" }, form({ ...savedOwnAccount, fromAddress: "noreply@example.com" }, { fromAddress: "" })).fromAddress).toBeNull();
    expect(buildSendingPatch(savedOwnAccount, form(savedOwnAccount)).fromAddress).toBeUndefined();
  });

  it("counts as another address only when it is not its own", () => {
    expect(sendsAsOtherAddress("noreply@example.com", "support@example.com")).toBe(true);
    expect(sendsAsOtherAddress(" SUPPORT@example.com", "support@example.com")).toBe(false);
    expect(sendsAsOtherAddress("", "support@example.com")).toBe(false);
  });

  it("marks the form changed when it is typed", () => {
    expect(sendingFormChanged(form(savedOwnAccount), form(savedOwnAccount, { fromAddress: "noreply@example.com" }))).toBe(true);
  });
});

describe("buildSendingPatch", () => {
  it("is empty when nothing changed", () => {
    expect(buildSendingPatch(savedSame, form(savedSame))).toEqual({});
    expect(buildSendingPatch(savedOwnAccount, form(savedOwnAccount))).toEqual({});
    expect(buildSendingPatch(savedDefault, form(savedDefault))).toEqual({});
  });

  it("sets up a new address to reply with its receiving account", () => {
    expect(buildSendingPatch(null, form(null, { fromName: "Abuse desk" }))).toEqual({
      sendMode: "own-smtp", smtpHost: "mail.example.com", smtpPort: 587, smtpEncryption: "tls", smtpPass: "", fromName: "Abuse desk",
    });
  });

  it("sends only the mode when going back to the default sender", () => {
    expect(buildSendingPatch(savedSame, form(savedSame, { sendMode: "workspace", fromName: "Changed" }))).toEqual({ sendMode: "workspace" });
  });

  it("drops the account of its own for the receiving one: user null, password empty", () => {
    const patch = buildSendingPatch(savedOwnAccount, form(savedOwnAccount, { sameAccount: true, smtpHost: "mail.example.com" }));
    expect(patch).toEqual({ smtpHost: "mail.example.com", smtpUser: null, smtpPass: "" });
  });

  it("sends a separate password only when typed", () => {
    expect(buildSendingPatch(savedOwnAccount, form(savedOwnAccount, { smtpPort: "465" }))).toEqual({ smtpPort: 465 });
    expect(buildSendingPatch(savedOwnAccount, form(savedOwnAccount, { smtpPass: "new" }))).toEqual({ smtpPass: "new" });
  });

  it("sends a blank name as unset", () => {
    expect(buildSendingPatch(savedSame, form(savedSame, { fromName: "  " }))).toEqual({ fromName: null });
  });
});

describe("buildTestSenderBody", () => {
  it("only names the mode outside its own server", () => {
    expect(buildTestSenderBody(savedDefault, form(savedDefault, { sendMode: "workspace" }), { mailboxId: "m1", imapPass: "" }))
      .toEqual({ mailboxId: "m1", sendMode: "workspace" });
  });

  it("signs in as the IMAP user with the saved IMAP password, or the one typed and not saved yet", () => {
    expect(buildTestSenderBody(savedSame, form(savedSame), { mailboxId: "m1", imapPass: "" })).toMatchObject({ smtpUser: "abuse@example.com", smtpPass: "" });
    expect(buildTestSenderBody(null, form(null), { imapPass: "imap-secret" }).smtpPass).toBe("imap-secret");
  });

  it("leaves the password out to use the saved SMTP one", () => {
    const body = buildTestSenderBody(savedOwnAccount, form(savedOwnAccount), { mailboxId: "m1", imapPass: "" });
    expect(body).not.toHaveProperty("smtpPass");
    expect(body.smtpUser).toBe("relay@example.com");
  });
});

describe("sendingBlocker", () => {
  it("needs nothing outside its own server", () => {
    expect(sendingBlocker(savedDefault, form(savedDefault))).toBeNull();
  });

  it("needs a host and a valid port", () => {
    expect(sendingBlocker(null, form(null, { smtpHost: "" }))).toBe("server");
    expect(sendingBlocker(null, form(null, { smtpPort: "99999" }))).toBe("server");
  });

  it("needs the receiving account's server, or a user and a password of its own", () => {
    expect(sendingBlocker(null, form(null))).toBeNull();
    expect(sendingBlocker(null, form(null, { smtpHost: "smtp.other.com" }))).toBe("sameAccountServer");
    expect(sendingBlocker(null, form(null, { sameAccount: false }))).toBe("user");
    expect(sendingBlocker(null, form(null, { sameAccount: false, smtpUser: "relay@example.com" }))).toBe("password");
    expect(sendingBlocker(savedOwnAccount, form(savedOwnAccount))).toBeNull();
  });
});

describe("changeSmtpHost", () => {
  it("unticks the receiving account when the server moves away from the incoming one", () => {
    const moved = changeSmtpHost(form(null), "smtp.other.com");
    expect(moved.dropped).toBe(true);
    expect(moved.form).toMatchObject({ smtpHost: "smtp.other.com", sameAccount: false });
  });

  it("keeps it on the same server, whatever the case", () => {
    expect(changeSmtpHost(form(null), "MAIL.example.com")).toMatchObject({ dropped: false, form: { sameAccount: true } });
  });
});

describe("replying from the alias the customer wrote to", () => {
  it("is on unless saved off, and only a change goes in the PATCH", () => {
    expect(form(savedSame).replyFromAlias).toBe(true);
    expect(buildSendingPatch(savedSame, form(savedSame))).not.toHaveProperty("replyFromAlias");
    expect(buildSendingPatch(savedSame, form(savedSame, { replyFromAlias: false }))).toMatchObject({ replyFromAlias: false });
    expect(form({ ...savedSame, replyFromAlias: false }).replyFromAlias).toBe(false);
  });

  it("is not sent when the address replies as the workspace", () => {
    expect(buildSendingPatch(savedDefault, form(savedDefault, { replyFromAlias: false }))).not.toHaveProperty("replyFromAlias");
  });
});

describe("outboundPlan", () => {
  it("is the usual patch and blocker while it is used", () => {
    const f = form(null, { smtpHost: "" });
    expect(outboundPlan(null, f, { unused: false })).toEqual({ patch: buildSendingPatch(null, f), blocker: "server" });
    // Half filled in on a saved mailbox: it blocks, instead of being dropped without a word
    const half = form(savedOwnAccount, { smtpHost: "" });
    expect(outboundPlan(savedOwnAccount, half, { unused: false })).toEqual({ patch: buildSendingPatch(savedOwnAccount, half), blocker: "server" });
  });

  it("unused and complete on a new mailbox: saves the whole connection, never blocks", () => {
    expect(outboundPlan(null, form(null, { fromName: "Abuse desk" }), { unused: true })).toEqual({
      patch: { sendMode: "own-smtp", smtpHost: "mail.example.com", smtpPort: 587, smtpEncryption: "tls", smtpPass: "", fromName: "Abuse desk" },
      blocker: null,
    });
  });

  it("unused and incomplete on a new mailbox: only the workspace sender, no SMTP fields, no blocker", () => {
    expect(outboundPlan(null, form(null, { sameAccount: false, fromName: "Abuse desk" }), { unused: true })).toEqual({ patch: { sendMode: "workspace" }, blocker: null });
    expect(outboundPlan(undefined, form(null, { smtpHost: "", smtpPort: "x" }), { unused: true })).toEqual({ patch: { sendMode: "workspace" }, blocker: null });
  });

  it("unused and incomplete on a saved mailbox: sends nothing of it and does not block, so what it saved is kept", () => {
    expect(outboundPlan(savedOwnAccount, form(savedOwnAccount, { smtpHost: "" }), { unused: true })).toEqual({ patch: {}, blocker: null });
    expect(outboundPlan(savedSame, form(savedSame, { sameAccount: false, smtpUser: "" }), { unused: true })).toEqual({ patch: {}, blocker: null });
    expect(outboundPlan(savedDefault, form(savedDefault, { sendMode: "own-smtp", smtpHost: "" }), { unused: true })).toEqual({ patch: {}, blocker: null });
  });

  it("unused and complete on a saved mailbox: saves only what changed, nothing when unchanged", () => {
    expect(outboundPlan(savedOwnAccount, form(savedOwnAccount, { smtpPort: "465" }), { unused: true })).toEqual({ patch: { smtpPort: 465 }, blocker: null });
    expect(outboundPlan(savedSame, form(savedSame), { unused: true })).toEqual({ patch: {}, blocker: null });
  });

  it("unused, the workspace sender counts as complete: its mode is saved", () => {
    expect(outboundPlan(savedSame, form(savedSame, { sendMode: "workspace" }), { unused: true })).toEqual({ patch: { sendMode: "workspace" }, blocker: null });
  });
});

describe("outboundPlan, in use, exact values", () => {
  it("half filled in: the blocker is there, never dropped", () => {
    expect(outboundPlan(null, form(null, { sameAccount: false }), { unused: false }).blocker).toBe("user");
    expect(outboundPlan(null, form(null, { sameAccount: false, smtpUser: "relay@example.com" }), { unused: false }).blocker).toBe("password");
    expect(outboundPlan(savedSame, form(savedSame, { smtpPort: "" }), { unused: false }).blocker).toBe("server");
  });

  it("half filled in on a new mailbox: the patch is the typed one, not the workspace sender", () => {
    expect(outboundPlan(null, form(null, { sameAccount: false }), { unused: false }).patch.sendMode).toBe("own-smtp");
  });

  it("complete on a new mailbox: the whole outbound patch, no blocker", () => {
    expect(outboundPlan(null, form(null, { fromName: "Abuse desk" }), { unused: false })).toEqual({
      patch: { sendMode: "own-smtp", smtpHost: "mail.example.com", smtpPort: 587, smtpEncryption: "tls", smtpPass: "", fromName: "Abuse desk" },
      blocker: null,
    });
  });

  it("complete on a saved mailbox: only what changed", () => {
    expect(outboundPlan(savedSame, form(savedSame), { unused: false })).toEqual({ patch: {}, blocker: null });
    expect(outboundPlan(savedOwnAccount, form(savedOwnAccount, { smtpPort: "465" }), { unused: false })).toEqual({ patch: { smtpPort: 465 }, blocker: null });
  });
});

describe("completeOwnOutbound", () => {
  it("is a connection of its own with nothing missing", () => {
    expect(completeOwnOutbound(null, form(null))).toBe(true);
    expect(completeOwnOutbound(savedOwnAccount, form(savedOwnAccount))).toBe(true);
  });

  it("is not one with something missing", () => {
    expect(completeOwnOutbound(null, form(null, { smtpHost: "" }))).toBe(false);
    expect(completeOwnOutbound(null, form(null, { smtpPort: "0" }))).toBe(false);
    expect(completeOwnOutbound(null, form(null, { sameAccount: false }))).toBe(false);
  });

  it("is not the workspace sender, which is no connection of its own", () => {
    expect(completeOwnOutbound(savedDefault, form(savedDefault))).toBe(false);
    expect(completeOwnOutbound(null, form(null, { sendMode: "workspace" }))).toBe(false);
  });
});

describe("outboundOffNote", () => {
  it("says a saved mailbox keeps its connection, whatever the form holds", () => {
    expect(outboundOffNote(true, true)).toBe("kept");
    expect(outboundOffNote(true, false)).toBe("kept");
  });

  it("says a new mailbox saves a complete connection without using it, and nothing about an incomplete one", () => {
    expect(outboundOffNote(false, true)).toBe("savedUnused");
    expect(outboundOffNote(false, false)).toBeNull();
  });
});

describe("sending nothing, one value", () => {
  it("writes every kind off as all, in any order", () => {
    expect(normalizeMuted(["received", "reply", "status-changed", "reopened", "satisfaction-survey"])).toBe("all");
    expect(normalizeMuted(["satisfaction-survey", "reopened", "status-changed", "reply", "received"])).toBe("all");
    expect(normalizeMuted("all")).toBe("all");
  });

  it("keeps a list with one kind still sent, and the empty list (everything)", () => {
    expect(normalizeMuted(["received", "reply", "status-changed", "reopened"])).toEqual(["received", "reply", "status-changed", "reopened"]);
    expect(normalizeMuted(["reply", "status-changed", "reopened", "satisfaction-survey"])).toEqual(["reply", "status-changed", "reopened", "satisfaction-survey"]);
    expect(normalizeMuted([])).toEqual([]);
  });

  it("remembers the last list chosen, never all", () => {
    expect(rememberedList([], ["reply"])).toEqual(["reply"]);
    expect(rememberedList(["reply"], "all")).toEqual(["reply"]);
    expect(rememberedList(["reply"], [])).toEqual([]);
  });

  it("turns sending off as all, and on with the remembered list (everything when there is none)", () => {
    expect(switchSending(false, ["reply"])).toBe("all");
    expect(switchSending(false, [])).toBe("all");
    expect(switchSending(true, ["reply", "reopened"])).toEqual(["reply", "reopened"]);
    expect(switchSending(true, [])).toEqual([]);
  });

  it("by the boxes: unticking the last one is the switch off, ticking one sends only it, the switch on brings the list back", () => {
    let muted = normalizeMuted(withNotice([], "reply", false));
    let remembered = rememberedList([], muted);
    expect(muted).toEqual(["reply"]);
    for (const kind of ["received", "status-changed", "reopened"] as const) {
      muted = normalizeMuted(withNotice(muted, kind, false));
      remembered = rememberedList(remembered, muted);
    }
    expect(muted).toEqual(["received", "reply", "status-changed", "reopened"]);
    muted = normalizeMuted(withNotice(muted, "satisfaction-survey", false));
    remembered = rememberedList(remembered, muted);
    expect(muted).toBe("all");
    expect(remembered).toEqual(["received", "reply", "status-changed", "reopened"]);
    expect(switchSending(true, remembered)).toEqual(["received", "reply", "status-changed", "reopened"]);
    // Ticking a box while nothing is sent sends that one alone
    expect(normalizeMuted(withNotice("all", "reply", true))).toEqual(["received", "status-changed", "reopened", "satisfaction-survey"]);
  });
});

describe("fromPreview, edges", () => {
  it("stands in for an address not typed yet, and ignores a blank or missing name", () => {
    expect(fromPreview("Abuse desk", "")).toBe("Abuse desk <…>");
    expect(fromPreview("Abuse desk", "  ", "(address)")).toBe("Abuse desk <(address)>");
    expect(fromPreview("   ", " abuse@example.com ")).toBe("abuse@example.com");
    expect(fromPreview(null, "abuse@example.com")).toBe("abuse@example.com");
    expect(fromPreview(undefined, "")).toBe("…");
  });
});

describe("unavailableSendModes", () => {
  it("offers everything with a workspace sender of its own", () => {
    expect(unavailableSendModes("own", "own-smtp", null)).toEqual([]);
  });

  it("does not offer replying as the workspace sender without one of its own: a mailbox never sends as the installation", () => {
    expect(unavailableSendModes("installation", "own-smtp", null)).toEqual(["workspace"]);
    expect(unavailableSendModes("none", "own-smtp", null)).toEqual(["workspace"]);
  });

  it("keeps the way chosen now selectable, so a mailbox is never shown on a disabled option", () => {
    expect(unavailableSendModes("none", "workspace", null)).toEqual([]);
  });

  it("keeps the way an existing mailbox was saved with, also after choosing another, so it can go back to it", () => {
    expect(unavailableSendModes("none", "own-smtp", { sendMode: "workspace" })).toEqual([]);
    // An older server says nothing: it replied as the workspace sender
    expect(unavailableSendModes("none", "own-smtp", { sendMode: null })).toEqual([]);
    expect(unavailableSendModes("installation", "own-smtp", { sendMode: "own-smtp" })).toEqual(["workspace"]);
  });
});

describe("sendingProblems", () => {
  const own = (over: Partial<SendingForm> = {}) => ({ ...initialSendingForm(null, imap), ...over });
  it("finds nothing in a complete form, or one not sending through its own server", () => {
    expect(sendingProblems(null, own())).toEqual([]);
    expect(sendingProblems(null, own({ sendMode: "workspace", smtpHost: "" }))).toEqual([]);
  });
  it("lists every missing field at once, with an account of its own", () => {
    expect(sendingProblems(null, own({ smtpHost: "", smtpPort: "0", sameAccount: false, smtpUser: "", smtpPass: "" }))).toEqual([
      { field: "smtpHost", code: "required" }, { field: "smtpPort", code: "invalid" },
      { field: "smtpUser", code: "required" }, { field: "smtpPass", code: "required" },
    ]);
  });
  it("says the receiving account cannot sign in on another server, on the box", () => {
    expect(sendingProblems(null, own({ smtpHost: "smtp.other.com" }))).toEqual([{ field: "sameAccount", code: "otherServer" }]);
  });
  it("takes a saved password that still applies", () => {
    expect(sendingProblems(savedOwnAccount, initialSendingForm(savedOwnAccount, imap))).toEqual([]);
  });
});

describe("sendTestRequired", () => {
  const opened = () => initialSendingForm(savedSame, imap);
  const editing = { adding: false, unused: false, imapPassTyped: false };
  it("always asks a new mailbox sending through its own server", () => {
    expect(sendTestRequired(initialSendingForm(null, imap), initialSendingForm(null, imap), { ...editing, adding: true })).toBe(true);
  });
  it("never while nothing is sent, nor through the workspace sender", () => {
    expect(sendTestRequired(opened(), opened(), { ...editing, adding: true, unused: true })).toBe(false);
    expect(sendTestRequired(opened(), { ...opened(), sendMode: "workspace" }, { ...editing, adding: true })).toBe(false);
  });
  it("editing, only once the way it signs in changed", () => {
    expect(sendTestRequired(opened(), opened(), editing)).toBe(false);
    expect(sendTestRequired(opened(), { ...opened(), fromName: "Desk" }, editing)).toBe(false);
    for (const change of [{ smtpHost: "smtp.other" }, { smtpPort: "465" }, { smtpEncryption: "none" }, { sameAccount: false }, { smtpUser: "u" }, { smtpPass: "p" }]) {
      expect(sendTestRequired(opened(), { ...opened(), ...change }, editing)).toBe(true);
    }
  });
  it("with the receiving account, a change of the Inbound account counts too", () => {
    expect(sendTestRequired(opened(), opened(), { ...editing, imapPassTyped: true })).toBe(true);
    expect(sendTestRequired(opened(), { ...opened(), imapUser: "other@example.com" }, editing)).toBe(true);
    expect(sendTestRequired(opened(), { ...opened(), imapHost: " MAIL.example.com " }, editing)).toBe(false);
  });
});

describe("modesLockedBySender", () => {
  it("keeps the workspace sender on its own server: the other ways are locked", () => {
    expect(modesLockedBySender(true, "own-smtp")).toEqual(["workspace"]);
  });
  it("locks nothing for any other mailbox", () => {
    expect(modesLockedBySender(false, "own-smtp")).toEqual([]);
    expect(modesLockedBySender(true, "workspace")).toEqual([]);
  });
});
