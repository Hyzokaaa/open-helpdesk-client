import { describe, expect, it } from "vitest";
import { addValues, cleanValueList, compactConditions, conditionsComplete, impossibleLines, mergeAlternatives, mergeImpossibleLines, mergeableAlternatives, newSet, repeatedValueIndexes, splitValues, type RuleCondition } from "./rule-conditions";
import { actionComplete, keepsNewTicketFromTeam, leavesUnassigned, notificationSettingsOf, silencesTeam, startFields, stopsCustomerEmails, notifyTargets, overwriteWarnings, resolvesTicket, statusesForRules, withNotifications, type NotificationSettings, type RuleAction, type RuleWithActions } from "./rule-actions";
import { CUSTOMER_NOTICE_KINDS } from "@modules/shared/domain/customer-notices";
import { keepingNoticeEvents } from "@modules/shared/domain/notice-choice";
import { AUTOMATED_SENDERS, automatedSendersRule, missingAutomatedSenders, withAutomatedSenders } from "./automated-senders";

describe("rule condition values", () => {
  it("splits pasted lists on commas, semicolons and line breaks", () => {
    expect(splitValues(" noreply@, no-reply@;robot@\nalert@ ,, ")).toEqual(["noreply@", "no-reply@", "robot@", "alert@"]);
  });

  it("adds values at the end without repeating one in another case", () => {
    expect(addValues(["noreply@"], ["NOREPLY@", "robot@"])).toEqual(["noreply@", "robot@"]);
  });

  it("is complete only when every condition has a value, and saves without the empty parts", () => {
    const sets = [newSet()];
    expect(conditionsComplete(sets)).toBe(false);
    sets[0].allOf[0].anyOf[0].values = ["x"];
    expect(conditionsComplete(sets)).toBe(true);
    expect(compactConditions([...sets, newSet()])).toEqual([{ allOf: [{ anyOf: [{ field: "from", operator: "contains", values: ["x"] }] }] }]);
  });
});

describe("overwrite warnings", () => {
  const above: RuleWithActions[] = [
    { id: "1", name: "Automated senders", isActive: true, stopProcessing: false, actions: [{ type: "add-tags", value: "t" }, { type: "set-department", value: "support" }] },
    { id: "2", name: "Old rule", isActive: false, stopProcessing: false, actions: [{ type: "set-priority", value: "high" }] },
  ];

  it("warns when a rule above sets the same field, saying whether it stops there", () => {
    expect(overwriteWarnings([{ type: "set-department", value: "monitoring" }], above))
      .toEqual([{ kind: "rule-above", ruleName: "Automated senders", aboveStops: false }]);
    expect(overwriteWarnings([{ type: "set-department" }], [{ ...above[0], stopProcessing: true }]))
      .toEqual([{ kind: "rule-above", ruleName: "Automated senders", aboveStops: true }]);
  });

  it("ignores inactive rules above, tags and reject", () => {
    expect(overwriteWarnings([{ type: "set-priority" }, { type: "add-tags" }, { type: "reject" }], above)).toEqual([null, null, null]);
  });

  it("warns on the second action of the same field in one rule", () => {
    expect(overwriteWarnings([{ type: "set-category", value: "a" }, { type: "set-category", value: "b" }], []))
      .toEqual([null, { kind: "earlier-in-rule" }]);
  });
});

describe("new actions", () => {
  it("warns about overwriting status and project, and custom fields only on the same field", () => {
    expect(overwriteWarnings([{ type: "set-status", value: "a" }, { type: "set-status", value: "b" }, { type: "set-project", value: "p" }], []))
      .toEqual([null, { kind: "earlier-in-rule" }, null]);
    expect(overwriteWarnings([
      { type: "set-custom-field", fieldId: "f1", value: "x" },
      { type: "set-custom-field", fieldId: "f2", value: "y" },
      { type: "set-custom-field", fieldId: "f1", value: "z" },
    ], [])).toEqual([null, null, { kind: "earlier-in-rule" }]);
    const above: RuleWithActions[] = [{ id: "1", name: "Field rule", isActive: true, stopProcessing: false, actions: [{ type: "set-custom-field", fieldId: "f2", value: "1" }] }];
    expect(overwriteWarnings([{ type: "set-custom-field", fieldId: "f1", value: "x" }, { type: "set-custom-field", fieldId: "f2", value: "y" }], above))
      .toEqual([null, { kind: "rule-above", ruleName: "Field rule", aboveStops: false }]);
  });

  it("adds up notify, participants, notifications and do-not-email instead of overwriting", () => {
    const above: RuleWithActions[] = [{ id: "1", name: "R", isActive: true, stopProcessing: false, actions: [{ type: "notify", value: "user:1" }, { type: "add-participants", value: "2" }, { type: "do-not-email", value: "sender" }, { type: "notifications", value: "none" }] }];
    expect(overwriteWarnings([{ type: "notify", value: "user:3" }, { type: "add-participants", value: "4" }, { type: "do-not-email", value: "sender" }, { type: "notifications", value: "everyone" }], above)).toEqual([null, null, null, null]);
  });

  it("is complete without a value only for actions that need none, and needs the field for a custom field", () => {
    expect(actionComplete({ type: "reject" })).toBe(true);
    // A comment needs its text
    expect(actionComplete({ type: "add-comment" })).toBe(false);
    expect(actionComplete({ type: "add-comment", value: "No action required." })).toBe(true);
    expect(actionComplete({ type: "do-not-email", value: "sender" })).toBe(true);
    // Notifications always say something: they start with a choice made
    expect(actionComplete({ type: "notifications", ...startFields("notifications") })).toBe(true);
    expect(actionComplete({ type: "set-status" })).toBe(false);
    expect(actionComplete({ type: "notify", value: "" })).toBe(false);
    expect(actionComplete({ type: "set-custom-field", value: "x" })).toBe(false);
    expect(actionComplete({ type: "set-custom-field", fieldId: "f" })).toBe(false);
    expect(actionComplete({ type: "set-custom-field", fieldId: "f", value: "false" })).toBe(true);
  });

  it("starts do-not-email on its only value, notifications telling the agents of nothing, and clears what the old type had", () => {
    expect(startFields("do-not-email")).toMatchObject({ value: "sender" });
    expect(startFields("notifications")).toMatchObject({ customerMuted: [], customerChannels: [], teamMuted: "all", teamChannels: [], value: undefined });
    expect(startFields("set-priority")).toMatchObject({ value: undefined, customerMuted: undefined, teamChannels: undefined, countInMetrics: undefined });
  });

  it("reads the four first values of notifications as the settings that do what each did", () => {
    const n = (value: string) => ({ type: "notifications" as const, value });
    // The customer's emails stopped, never what they see in the app; the agents missed only the new ticket notice
    expect(notificationSettingsOf(n("none"))).toEqual({ customer: { muted: [], mutedChannels: ["email"] }, team: { muted: ["created"], mutedChannels: [] } });
    expect(notificationSettingsOf(n("everyone"))).toEqual({ customer: { muted: [], mutedChannels: [] }, team: { muted: [], mutedChannels: [] } });
    expect(["everyone", "team-only", "customer-only", "none"].map((v) => [stopsCustomerEmails(n(v)), silencesTeam(n(v)), keepsNewTicketFromTeam(n(v))]))
      .toEqual([[false, false, false], [true, false, false], [false, true, true], [true, true, true]]);
    expect(stopsCustomerEmails({ type: "do-not-email", value: "sender" })).toBe(true);
    expect(silencesTeam({ type: "do-not-email", value: "sender" })).toBe(false);
  });

  it("tells who a notifications action leaves out of what", () => {
    const n = (fields: object) => ({ type: "notifications" as const, customerMuted: [], customerChannels: [], teamMuted: [], teamChannels: [], ...fields });
    // Only the confirmation off is not every email; the email way off is
    expect(stopsCustomerEmails(n({ customerMuted: ["received"] }))).toBe(false);
    expect(stopsCustomerEmails(n({ customerChannels: ["email"] }))).toBe(true);
    expect(stopsCustomerEmails(n({ customerMuted: "all" }))).toBe(true);
    // A mention off keeps something from the agents, but not the new ticket; a way off keeps it from someone
    expect([silencesTeam(n({ teamMuted: ["mention"] })), keepsNewTicketFromTeam(n({ teamMuted: ["mention"] }))]).toEqual([true, false]);
    expect(keepsNewTicketFromTeam(n({ teamChannels: ["rooms"] }))).toBe(true);
    expect(keepsNewTicketFromTeam(n({ teamMuted: "all" }))).toBe(true);
  });

  it("saves the settings in order, and nobody told as all with no ways", () => {
    const base = { type: "notifications" as const, value: "customer-only" };
    expect(withNotifications(base, { customer: { muted: ["reply", "received"], mutedChannels: [] }, team: { muted: ["mention", "created"], mutedChannels: ["rooms", "inApp"] } }))
      .toEqual({ type: "notifications", customerMuted: ["received", "reply"], customerChannels: [], teamMuted: ["created", "mention"], teamChannels: ["inApp", "rooms"] });
    // Every way off, or every event off, is nobody told
    expect(withNotifications(base, { customer: { muted: [], mutedChannels: ["email", "inApp"] }, team: { muted: [], mutedChannels: [] } }))
      .toMatchObject({ customerMuted: "all", customerChannels: [] });
  });

  it("keeps what a rule has about a notice that is not offered, whichever side is edited", () => {
    const events = CUSTOMER_NOTICE_KINDS, hidden = ["satisfaction-survey" as const];
    const edit = (action: RuleAction, next: NotificationSettings["customer"]) => {
      const settings = notificationSettingsOf(action);
      return withNotifications(action, { ...settings, customer: keepingNoticeEvents(settings.customer, next, hidden, events) });
    };
    const off: RuleAction = { type: "notifications", customerMuted: ["satisfaction-survey"], customerChannels: [], teamMuted: ["sla-breached"], teamChannels: [] };
    expect(edit(off, { muted: ["reply"], mutedChannels: [] })).toEqual({ ...off, customerMuted: ["reply", "satisfaction-survey"] });
    expect(edit(edit(off, { muted: "all", mutedChannels: [] }), { muted: [], mutedChannels: [] })).toEqual(off);
    // On, it stays on with nobody told of the rest, and back
    const on: RuleAction = { ...off, customerMuted: [] };
    const silenced = edit(on, { muted: "all", mutedChannels: [] });
    expect(silenced.customerMuted).not.toBe("all");
    expect(silenced.customerMuted).not.toContain("satisfaction-survey");
    expect(edit(silenced, { muted: [], mutedChannels: [] })).toEqual(on);
    // Editing the agents alone
    const { customer } = notificationSettingsOf(off);
    expect(withNotifications(off, { customer, team: { muted: [], mutedChannels: [] } }).customerMuted).toEqual(["satisfaction-survey"]);
  });

  it("reads notify targets and leaves anything else aside", () => {
    expect(notifyTargets("user:1, department:2,customer:3,user:,bad")).toEqual([{ kind: "user", id: "1" }, { kind: "department", id: "2" }]);
  });

  const statuses = [
    { id: "open", behaviour: "open", isActive: true },
    { id: "work", behaviour: "in-progress", isActive: true },
    { id: "done", behaviour: "resolved", isActive: true },
    { id: "spam", behaviour: "discarded", isActive: true },
    { id: "old", behaviour: "pending", isActive: false },
  ];

  it("offers every active status, a resolved one too", () => {
    expect(statusesForRules(statuses).map((s) => s.id)).toEqual(["open", "work", "done", "spam"]);
  });

  it("asks whether the tickets count in the reports only when the rule resolves them", () => {
    expect(resolvesTicket({ type: "set-status", value: "done" }, statuses)).toBe(true);
    expect(resolvesTicket({ type: "set-status", value: "work" }, statuses)).toBe(false);
    expect(resolvesTicket({ type: "set-priority", value: "done" }, statuses)).toBe(false);
  });

  it("tells when a work status leaves the ticket with nobody assigned", () => {
    const status = { type: "set-status" as const, value: "work" };
    expect(leavesUnassigned(status, [status], statuses)).toBe(true);
    expect(leavesUnassigned(status, [status, { type: "assign-to", value: "u" }], statuses)).toBe(false);
    expect(leavesUnassigned({ type: "set-status", value: "open" }, [], statuses)).toBe(false);
    expect(leavesUnassigned({ type: "set-status", value: "spam" }, [], statuses)).toBe(false);
  });
});

describe("common filters for automated senders", () => {
  const from = (values: string[]) => [{ allOf: [{ anyOf: [{ field: "from" as const, operator: "starts-with" as const, values }] }] }];

  it("counts the senders of any rule that rejects or stops emails, whatever its name", () => {
    const rules = [
      { name: "Bounces", conditions: from(["Bounce@", "noreply@"]), actions: [{ type: "reject" as const }] },
      { name: "Robots", conditions: from(["postmaster@"]), actions: [{ type: "do-not-email" as const, value: "sender" }] },
      { name: "Quiet", conditions: from(["no_reply@"]), actions: [{ type: "notifications" as const, value: "team-only" }] },
      { name: "Team quiet", conditions: from(["mailer-daemon@"]), actions: [{ type: "notifications" as const, value: "customer-only" }] },
      { name: "Tags", conditions: from(["no-reply@"]), actions: [{ type: "add-tags" as const, value: "t" }] },
    ];
    // Telling only the team keeps the sender from emails; telling only the customer does not
    expect(missingAutomatedSenders(rules)).toEqual(["no-reply@", "mailer-daemon@"]);
    expect(missingAutomatedSenders([])).toEqual(AUTOMATED_SENDERS);
  });

  it("finds the rule to extend by name, only when it stops emails", () => {
    const rejecting = { name: "Automated senders", conditions: from(["a@"]), actions: [{ type: "reject" as const }] };
    const stopping = { ...rejecting, actions: [{ type: "do-not-email" as const }] };
    expect(automatedSendersRule([rejecting], "Automated senders")).toBeUndefined();
    expect(automatedSendersRule([rejecting, stopping], "Automated senders")).toBe(stopping);
  });

  it("adds the senders where they only widen the rule", () => {
    expect(withAutomatedSenders(from(["noreply@"]), ["bounce@"])).toEqual(from(["noreply@", "bounce@"]));
    const narrow = [{ allOf: [...from(["noreply@"])[0].allOf, { anyOf: [{ field: "subject" as const, operator: "contains" as const, values: ["x"] }] }] }];
    expect(withAutomatedSenders(narrow, ["bounce@"])).toEqual([...narrow, ...from(["bounce@"])]);
  });
});

describe("values window and merging alternatives", () => {
  it("cleans an edited list: trims, drops blanks and keeps repeats once", () => {
    expect(cleanValueList([" noreply@ ", "", "NoReply@", "robot@"])).toEqual(["noreply@", "robot@"]);
  });

  it("marks the values that repeat an earlier one", () => {
    expect([...repeatedValueIndexes(["a@", "b@", " A@", "", "b@"])]).toEqual([2, 4]);
  });

  const from = (...values: string[]): RuleCondition => ({ field: "from", operator: "starts-with", values });
  const subject: RuleCondition = { field: "subject", operator: "contains", values: ["invoice"] };

  it("finds alternatives that test the same field the same way", () => {
    expect(mergeableAlternatives({ anyOf: [from("noreply@"), subject, from("robot@"), from("bounce@")] })).toEqual({ field: "from", operator: "starts-with", count: 3 });
    expect(mergeableAlternatives({ anyOf: [from("noreply@"), subject] })).toBeNull();
  });

  it("folds them into the first one, keeping the others in place", () => {
    const line = mergeAlternatives({ anyOf: [from("noreply@"), subject, from("robot@", "NOREPLY@"), from("bounce@")] });
    expect(line.anyOf).toEqual([from("noreply@", "robot@", "bounce@"), subject]);
  });
});

describe("lines that must all match but cannot", () => {
  const line = (field: RuleCondition["field"], operator: RuleCondition["operator"], ...values: string[]) => ({ anyOf: [{ field, operator, values }] });

  it("finds sender lines with distinct prefixes joined by and, as carried over from the old format", () => {
    const set = { allOf: [line("subject", "contains", "x"), line("from", "starts-with", "noreply@"), line("from", "contains", "b"), line("from", "starts-with", "mailer-daemon@"), line("from", "starts-with", "bounce@")] };
    expect(impossibleLines(set)).toEqual({ field: "from", operator: "starts-with", lines: [1, 3, 4] });
  });

  it("shows no hint when one address could pass two of the lines", () => {
    expect(impossibleLines({ allOf: [line("from", "starts-with", "no"), line("from", "starts-with", "noreply@")] })).toBeNull();
    expect(impossibleLines({ allOf: [line("from", "ends-with", "x.com"), line("from", "ends-with", "@mail.x.com")] })).toBeNull();
    expect(impossibleLines({ allOf: [line("from", "equals", "a@x"), line("from", "equals", "b@x", " A@X")] })).toBeNull();
    expect(impossibleLines({ allOf: [line("from", "ends-with", "@x.com"), line("from", "ends-with", "@y.com")] })).toEqual({ field: "from", operator: "ends-with", lines: [0, 1] });
  });

  it("leaves To/CC, contains, subject, framed groups and a single line alone", () => {
    expect(impossibleLines({ allOf: [line("to", "equals", "a@x"), line("to", "equals", "b@x")] })).toBeNull();
    expect(impossibleLines({ allOf: [line("from", "contains", "a"), line("from", "contains", "b")] })).toBeNull();
    expect(impossibleLines({ allOf: [line("subject", "equals", "a"), line("subject", "equals", "b")] })).toBeNull();
    expect(impossibleLines({ allOf: [line("from", "equals", "a@x"), { anyOf: [...line("from", "equals", "b@x").anyOf, ...line("subject", "equals", "c").anyOf] }] })).toBeNull();
    expect(impossibleLines({ allOf: [line("from", "ends-with", "@x")] })).toBeNull();
  });

  it("makes them one row where the first was, with every value once", () => {
    const set = { allOf: [line("subject", "contains", "x"), line("from", "equals", "a@x", "c@x"), line("from", "contains", "b"), line("from", "equals", "d@x ", "C@x2")] };
    const group = impossibleLines(set)!;
    expect(mergeImpossibleLines(set, group)).toEqual({ allOf: [line("subject", "contains", "x"), line("from", "equals", "a@x", "c@x", "d@x", "C@x2"), line("from", "contains", "b")] });
  });
});
