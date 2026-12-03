import { describe, expect, it } from "vitest";
import { EDIT_TABS, INBOUND_ADVANCED_FIELDS, MAILBOX_STEPS, MailboxFormState, SUMMARY_SECTIONS, advancedExpanded, errorCountByStep, errorFor, errorMessageKey, firstError, mailboxFormErrors, nextStep, stepInfoKey, stepLabelKey, stepNumber, summaryChangeTarget, unsavedSteps, visibleSteps } from "./mailbox-form-steps";
import { translate } from "@modules/app/i18n/translations";

const ok: MailboxFormState = {
  address: "abuse@example.com",
  addressValid: true,
  imapHost: "imap.example.com",
  portValid: true,
  imapUser: "abuse@example.com",
  hasPassword: true,
  requireTest: true,
  testResult: { success: true },
  aliasBlocker: null,
  readFromProblem: null,
  sendingProblems: [],
};
const user = [{ field: "smtpUser", code: "required" }] as const;
const host = [{ field: "smtpHost", code: "required" }] as const;
const pass = [{ field: "smtpPass", code: "required" }] as const;

describe("mailboxFormErrors", () => {
  it("finds nothing in a complete, tested mailbox", () => {
    expect(mailboxFormErrors(ok)).toEqual([]);
  });

  it("lists every missing account field, in their order, on Inbound, and does not ask for a test yet", () => {
    const errors = mailboxFormErrors({ ...ok, address: "", imapHost: " ", portValid: false, imapUser: "", hasPassword: false, testResult: null });
    expect(errors.map((e) => `${e.step}/${e.field}:${e.code}`)).toEqual([
      "inbound/address:required", "inbound/imapHost:required", "inbound/imapPort:invalid", "inbound/imapUser:required", "inbound/imapPass:required",
    ]);
  });

  it("says an address that is not one is invalid", () => {
    expect(mailboxFormErrors({ ...ok, address: "abuse@", addressValid: false })).toEqual([{ step: "inbound", field: "address", code: "invalid" }]);
  });

  it("asks a new mailbox for a test, or a passing one", () => {
    expect(mailboxFormErrors({ ...ok, testResult: null })).toEqual([{ step: "inbound", field: "test", code: "notTested" }]);
    expect(mailboxFormErrors({ ...ok, testResult: { success: false } })).toEqual([{ step: "inbound", field: "test", code: "failed" }]);
  });

  it("lets an existing mailbox save without testing again", () => {
    expect(mailboxFormErrors({ ...ok, requireTest: false, testResult: null })).toEqual([]);
  });

  it("puts aliases and the read-from moment on Inbound (step 1), and the sending on Outbound (step 2)", () => {
    const errors = mailboxFormErrors({ ...ok, aliasBlocker: "aliasTyped", readFromProblem: "future", sendingProblems: [...pass] });
    expect(errors).toEqual([
      { step: "inbound", field: "alias", code: "aliasTyped" },
      { step: "inbound", field: "readFrom", code: "future" },
      { step: "outbound", field: "smtpPass", code: "required" },
    ]);
  });

  it("lists every missing field of the outgoing server at once, each on its own", () => {
    const errors = mailboxFormErrors({ ...ok, sendingProblems: [{ field: "smtpHost", code: "required" }, { field: "smtpPort", code: "invalid" }, { field: "smtpUser", code: "required" }, { field: "smtpPass", code: "required" }] });
    expect(errors.map((e) => `${e.field}:${e.code}`)).toEqual(["smtpHost:required", "smtpPort:invalid", "smtpUser:required", "smtpPass:required"]);
    expect(errorCountByStep(errors).outbound).toBe(4);
  });

  it("asks for a passing sending test when it is required, once nothing is missing", () => {
    expect(mailboxFormErrors({ ...ok, requireSendTest: true, sendTestResult: null })).toEqual([{ step: "outbound", field: "sendTest", code: "notTested" }]);
    expect(mailboxFormErrors({ ...ok, requireSendTest: true, sendTestResult: { success: false } })).toEqual([{ step: "outbound", field: "sendTest", code: "failed" }]);
    expect(mailboxFormErrors({ ...ok, requireSendTest: true, sendTestResult: { success: true } })).toEqual([]);
    expect(mailboxFormErrors({ ...ok, requireSendTest: false, sendTestResult: null })).toEqual([]);
    // Something missing first: the test is asked for once there is something to test with
    expect(mailboxFormErrors({ ...ok, requireSendTest: true, sendingProblems: [...user] }).map((e) => e.field)).toEqual(["smtpUser"]);
  });

  it("puts a Sent folder that is the read folder on Outbound, after the sending", () => {
    expect(mailboxFormErrors({ ...ok, sentFolderProblem: "sameAsRead" })).toEqual([{ step: "outbound", field: "sentFolder", code: "sameAsRead" }]);
    expect(mailboxFormErrors({ ...ok, sendingProblems: [...user], sentFolderProblem: "sameAsRead" })).toEqual([
      { step: "outbound", field: "smtpUser", code: "required" },
      { step: "outbound", field: "sentFolder", code: "sameAsRead" },
    ]);
    expect(mailboxFormErrors({ ...ok, sentFolderProblem: null })).toEqual([]);
  });

  it("says why the Sent folder cannot be saved, in each language", () => {
    const key = errorMessageKey({ step: "outbound", field: "sentFolder", code: "sameAsRead" });
    expect(key).toBe("mailbox.fieldError.sentFolder.sameAsRead");
    expect(translate(key, "en")).toBe("The Sent folder cannot be the folder this mailbox reads.");
    expect(translate(key, "es")).toBe("La carpeta Enviados no puede ser la carpeta que lee este buzón.");
  });

  it("never puts an error on Triggers or the review: nothing there blocks saving", () => {
    const errors = mailboxFormErrors({ ...ok, address: "", aliasBlocker: "aliasSaved", readFromProblem: "invalid", sendingProblems: [...host] });
    expect(errors.some((e) => (e.step as string) === "triggers" || (e.step as string) === "summary")).toBe(false);
    expect(errors.map((e) => e.step)).toEqual(["inbound", "inbound", "inbound", "outbound"]);
  });
});

describe("errorCountByStep and firstError", () => {
  it("counts the errors of each step for the red mark on its tab", () => {
    const errors = mailboxFormErrors({ ...ok, imapHost: "", hasPassword: false, readFromProblem: "missing", sendingProblems: [...host] });
    expect(errorCountByStep(errors)).toEqual({ inbound: 3, outbound: 1, triggers: 0, summary: 0 });
    expect(errorCountByStep([])).toEqual({ inbound: 0, outbound: 0, triggers: 0, summary: 0 });
  });

  it("counts a sending error on Outbound alone", () => {
    expect(errorCountByStep(mailboxFormErrors({ ...ok, sendingProblems: [...user] }))).toEqual({ inbound: 0, outbound: 1, triggers: 0, summary: 0 });
  });

  it("goes to the first field of the first step with errors, in the form's order", () => {
    expect(firstError(mailboxFormErrors({ ...ok, sendingProblems: [...user], readFromProblem: "missing" }))).toEqual({ step: "inbound", field: "readFrom", code: "missing" });
    expect(firstError(mailboxFormErrors({ ...ok, sendingProblems: [...user], imapUser: "" }))?.field).toBe("imapUser");
    expect(firstError([])).toBeNull();
  });

  it("goes to Outbound when the sending is the only error", () => {
    expect(firstError(mailboxFormErrors({ ...ok, sendingProblems: [...pass] }))).toEqual({ step: "outbound", field: "smtpPass", code: "required" });
  });

  it("walks the steps in the form's order, not the order the errors were listed in", () => {
    const listed = [
      { step: "outbound", field: "smtpHost", code: "required" },
      { step: "inbound", field: "imapHost", code: "required" },
    ] as const;
    expect(firstError([...listed])).toEqual({ step: "inbound", field: "imapHost", code: "required" });
  });

  it("finds the error of one field", () => {
    const errors = mailboxFormErrors({ ...ok, hasPassword: false });
    expect(errorFor(errors, "imapPass")?.code).toBe("required");
    expect(errorFor(errors, "address")).toBeNull();
  });
});

describe("nextStep and errorMessageKey", () => {
  it("moves on through the steps and stops at the last", () => {
    expect(nextStep("inbound", MAILBOX_STEPS)).toBe("outbound");
    expect(nextStep("outbound", MAILBOX_STEPS)).toBe("triggers");
    expect(nextStep("triggers", MAILBOX_STEPS)).toBe("summary");
    expect(nextStep("summary", MAILBOX_STEPS)).toBeNull();
  });

  it("editing, moves from the review to Inbound and ends on Triggers", () => {
    expect(nextStep("summary", EDIT_TABS)).toBe("inbound");
    expect(nextStep("triggers", EDIT_TABS)).toBeNull();
  });

  it("names the message of each error", () => {
    expect(errorMessageKey({ step: "inbound", field: "imapHost", code: "required" })).toBe("mailbox.fieldError.imapHost.required");
    expect(errorMessageKey({ step: "inbound", field: "alias", code: "aliasSaved" })).toBe("mailbox.saveBlocked.aliasSaved");
    expect(errorMessageKey({ step: "outbound", field: "smtpUser", code: "required" })).toBe("mailbox.fieldError.smtpUser.required");
    expect(errorMessageKey({ step: "outbound", field: "sendTest", code: "notTested" })).toBe("mailbox.fieldError.sendTest.notTested");
    for (const e of [
      { step: "outbound", field: "smtpHost", code: "required" }, { step: "outbound", field: "smtpPort", code: "invalid" },
      { step: "outbound", field: "smtpUser", code: "required" }, { step: "outbound", field: "smtpPass", code: "required" },
      { step: "outbound", field: "sameAccount", code: "otherServer" }, { step: "outbound", field: "sendTest", code: "notTested" },
      { step: "outbound", field: "sendTest", code: "failed" },
    ] as const) {
      const key = errorMessageKey(e);
      expect(translate(key, "en")).not.toBe(key);
      expect(translate(key, "es")).not.toBe(key);
    }
  });
});

describe("the four steps", () => {
  it("are Inbound, Outbound, Triggers and the review, in that order", () => {
    expect(MAILBOX_STEPS).toEqual(["inbound", "outbound", "triggers", "summary"]);
    expect(EDIT_TABS).toEqual(["summary", "inbound", "outbound", "triggers"]);
  });

  it("opens editing on the review, with the same four parts", () => {
    expect(EDIT_TABS[0]).toBe("summary");
    expect([...EDIT_TABS].sort()).toEqual([...MAILBOX_STEPS].sort());
  });

  it("review Inbound, Outbound and Triggers, each one a step to change it on", () => {
    expect(SUMMARY_SECTIONS).toEqual(["inbound", "outbound", "triggers"]);
    for (const s of SUMMARY_SECTIONS) expect(MAILBOX_STEPS).toContain(s);
  });

  it("are all shown, add and edit, whatever is sent", () => {
    expect(visibleSteps("add")).toEqual(["inbound", "outbound", "triggers", "summary"]);
    expect(visibleSteps("edit")).toEqual(["summary", "inbound", "outbound", "triggers"]);
    // A copy: changing it never changes the steps themselves
    const shown = visibleSteps("add");
    shown.pop();
    expect(visibleSteps("add")).toHaveLength(4);
  });

  it("are numbered 1 to 4 with a fixed place for each (Step 2 of 4: Outbound)", () => {
    const add = visibleSteps("add");
    expect(add.map((s) => stepNumber(s, add))).toEqual([1, 2, 3, 4]);
    expect(stepNumber("outbound", add)).toBe(2);
    const heading = translate("emailAddresses.stepHeading", "en").replace("{n}", String(stepNumber("outbound", add))).replace("{total}", String(add.length)).replace("{label}", translate(stepLabelKey("outbound"), "en"));
    expect(heading).toBe("Step 2 of 4: Outbound");
  });
});

describe("summaryChangeTarget", () => {
  it("leads each block to its own step while something is sent", () => {
    expect(SUMMARY_SECTIONS.map((s) => summaryChangeTarget(s, false))).toEqual(["inbound", "outbound", "triggers"]);
  });

  it("leads Triggers to Outbound while nothing is sent, the others to their own", () => {
    expect(SUMMARY_SECTIONS.map((s) => summaryChangeTarget(s, true))).toEqual(["inbound", "outbound", "outbound"]);
  });
});

describe("unsavedSteps", () => {
  it("marks the parts with unsaved edits, never the review", () => {
    expect(unsavedSteps({ inbound: true, triggers: true })).toEqual({ inbound: true, outbound: false, triggers: true, summary: false });
    expect(unsavedSteps({ outbound: true, summary: true })).toEqual({ inbound: false, outbound: true, triggers: false, summary: false });
    expect(unsavedSteps({})).toEqual({ inbound: false, outbound: false, triggers: false, summary: false });
  });
});

describe("the Advanced section of Inbound", () => {
  it("follows the values until the admin chooses: open when something is not the default", () => {
    expect(advancedExpanded(null, false, [])).toBe(false);
    expect(advancedExpanded(null, true, [])).toBe(true);
  });

  it("stays as the admin left it", () => {
    expect(advancedExpanded(true, false, [])).toBe(true);
    expect(advancedExpanded(false, true, [])).toBe(false);
  });

  it("opens, whatever was chosen, while one of its fields has an error", () => {
    const errors = mailboxFormErrors({ ...ok, readFromProblem: "missing" });
    expect(advancedExpanded(false, false, errors, ["readFrom"])).toBe(true);
    // An error elsewhere does not open it
    expect(advancedExpanded(false, false, errors, ["imapHost"])).toBe(false);
    expect(advancedExpanded(false, false, errors)).toBe(false);
  });

  it("holds no field that can be wrong today", () => {
    expect(INBOUND_ADVANCED_FIELDS).toEqual([]);
  });
});

describe("names and explanations", () => {
  const en = (k: string) => translate(k, "en");
  const es = (k: string) => translate(k, "es");

  it("have a name and a one-line explanation in every language", () => {
    for (const step of MAILBOX_STEPS) {
      for (const lang of ["en", "es"] as const) {
        expect(translate(stepLabelKey(step), lang)).not.toBe(stepLabelKey(step));
        expect(translate(stepInfoKey(step), lang)).not.toBe(stepInfoKey(step));
        expect(translate(stepInfoKey(step, true), lang)).not.toBe(stepInfoKey(step, true));
      }
    }
    expect(translate(stepInfoKey("summary"), "en")).toBe("What this mailbox will do, in plain words. Nothing is saved until you connect it.");
    expect(translate(stepInfoKey("summary", true), "en")).toBe("What this mailbox will do, in plain words. Nothing changes until you save.");
    expect(stepInfoKey("inbound", true)).toBe("emailAddresses.stepInfo.inbound");
  });

  it("names the tabs without a protocol", () => {
    expect(MAILBOX_STEPS.map((s) => en(stepLabelKey(s)))).toEqual(["Inbound", "Outbound", "Triggers", "Review"]);
    expect(MAILBOX_STEPS.map((s) => es(stepLabelKey(s)))).toEqual(["Entrada", "Salida", "Avisos", "Resumen"]);
    for (const s of MAILBOX_STEPS) expect(en(stepLabelKey(s))).not.toMatch(/IMAP|SMTP/);
  });

  it("explains each step", () => {
    expect(en(stepInfoKey("inbound"))).toBe("The mail account the helpdesk reads (IMAP) and which emails become tickets.");
    expect(es(stepInfoKey("inbound"))).toBe("La cuenta que lee el helpdesk (IMAP) y qué correos se convierten en tickets.");
    expect(en(stepInfoKey("outbound"))).toBe("Who customers see as the sender and which server (SMTP) delivers it, or send nothing.");
    expect(es(stepInfoKey("outbound"))).toBe("A quién ven los clientes como remitente y qué servidor (SMTP) lo entrega, o no enviar nada.");
    expect(en(stepInfoKey("triggers"))).toBe("Which events email the customer automatically.");
    expect(es(stepInfoKey("triggers"))).toBe("Qué eventos envían un correo automático al cliente.");
  });
});
