import { describe, expect, it } from "vitest";
import { customerNoticesOrigin, customerNoticesOriginText, isNoticeMuted, mutedKinds, replyNotEmailedReason, sameMuted, sendsEverything, sendsNothing, withNotice } from "./customer-notices";
import { translate } from "@modules/app/i18n/translations";

describe("customer notices", () => {
  it("reads 'all' as every kind muted, also for an older server that sends nothing", () => {
    expect(isNoticeMuted({ muted: "all" }, "reply")).toBe(true);
    expect(isNoticeMuted({ muted: ["received"] }, "reply")).toBe(false);
    expect(isNoticeMuted(undefined, "reply")).toBe(false);
    expect(mutedKinds({ muted: ["satisfaction-survey", "received"] })).toEqual(["received", "satisfaction-survey"]);
  });

  it("sends nothing when muted as a whole or kind by kind, and everything when nothing is muted", () => {
    expect(sendsNothing({ muted: "all" })).toBe(true);
    expect(sendsNothing({ muted: ["received", "reply", "status-changed", "reopened", "satisfaction-survey"] })).toBe(true);
    expect(sendsNothing({ muted: ["received"] })).toBe(false);
    expect(sendsEverything({ muted: [] })).toBe(true);
    expect(sendsEverything(null)).toBe(true);
  });

  it("turning one kind on from 'all' lists the others one by one", () => {
    expect(withNotice("all", "reply", true)).toEqual(["received", "status-changed", "reopened", "satisfaction-survey"]);
    expect(withNotice([], "satisfaction-survey", false)).toEqual(["satisfaction-survey"]);
    expect(withNotice(["reopened"], "received", false)).toEqual(["received", "reopened"]);
    expect(withNotice(["reopened"], "reopened", true)).toEqual([]);
  });

  it("compares muted values without caring about order", () => {
    expect(sameMuted(["reply", "received"], ["received", "reply"])).toBe(true);
    expect(sameMuted("all", "all")).toBe(true);
    expect(sameMuted("all", [])).toBe(false);
  });

  it("says when a reply will not be emailed, passing on where it was set when the server says", () => {
    expect(replyNotEmailedReason({ muted: [] })).toBeNull();
    expect(replyNotEmailedReason({ muted: ["received"] })).toBeNull();
    const rule = { by: "rule" as const, label: "Abuse robots", id: "r1", at: "2026-11-28T10:00:00Z" };
    expect(replyNotEmailedReason({ muted: "all", setBy: rule })).toEqual({ setBy: rule });
    // Without setBy (it is only sent to the team) there is just the fact, no origin
    expect(replyNotEmailedReason({ muted: ["reply"] })).toEqual({ setBy: null });
  });
});

describe("customerNoticesOrigin", () => {
  const at = "2026-11-28T10:00:00Z";

  it("names the mailbox, rule or person as a past fact, and nothing without setBy", () => {
    expect(customerNoticesOrigin({ by: "mailbox", label: "abuse@example.com", at })).toEqual({ key: "ticketDetail.customerEmails.setBy.mailbox", label: "abuse@example.com" });
    expect(customerNoticesOrigin({ by: "rule", label: "Abuse robots", at })).toEqual({ key: "ticketDetail.customerEmails.setBy.rule", label: "Abuse robots" });
    // The person made the last change, which may have been about another kind: "last changed by", never "turned off"
    expect(customerNoticesOrigin({ by: "agent", label: "Ana", at })).toEqual({ key: "ticketDetail.customerEmails.setBy.agent", label: "Ana" });
    expect(customerNoticesOrigin(null)).toBeNull();
    expect(customerNoticesOrigin(undefined)).toBeNull();
  });

  it("falls back to unnamed texts, and an import names nobody", () => {
    expect(customerNoticesOrigin({ by: "rule", at })).toEqual({ key: "ticketDetail.customerEmails.setBy.ruleUnnamed", label: null });
    expect(customerNoticesOrigin({ by: "mailbox", label: "  ", at })).toEqual({ key: "ticketDetail.customerEmails.setBy.mailboxUnnamed", label: null });
    expect(customerNoticesOrigin({ by: "agent", at })).toEqual({ key: "ticketDetail.customerEmails.setBy.agentUnnamed", label: null });
    expect(customerNoticesOrigin({ by: "import", label: "x", at })).toEqual({ key: "ticketDetail.customerEmails.setBy.import", label: null });
  });

  it("writes the line out with the label in place", () => {
    const t = (key: string) => (key === "ticketDetail.customerEmails.setBy.agent" ? "Last changed by {label}" : key);
    expect(customerNoticesOriginText({ by: "agent", label: "Ana", at }, t)).toBe("Last changed by Ana");
    expect(customerNoticesOriginText(undefined, t)).toBeNull();
  });
});

describe("customer notices, boundaries", () => {
  const at = "2026-11-28T10:00:00Z";
  const fourOfFive = ["received", "reply", "status-changed", "reopened"] as const;

  it("does not send nothing while any one kind is still sent, nor for an older server", () => {
    expect(sendsNothing({ muted: [...fourOfFive] })).toBe(false);
    expect(sendsNothing({ muted: [] })).toBe(false);
    expect(sendsNothing(null)).toBe(false);
    expect(sendsNothing(undefined)).toBe(false);
    expect(sendsEverything({ muted: "all" })).toBe(false);
    expect(sendsEverything({ muted: ["reply"] })).toBe(false);
  });

  it("lists every kind as muted for 'all', and none for nothing muted", () => {
    expect(mutedKinds({ muted: "all" })).toEqual(["received", "reply", "status-changed", "reopened", "satisfaction-survey"]);
    expect(mutedKinds({ muted: [] })).toEqual([]);
    expect(mutedKinds(null)).toEqual([]);
    expect(isNoticeMuted({ muted: "all" }, "satisfaction-survey")).toBe(true);
    expect(isNoticeMuted({ muted: ["reply"] }, "reply")).toBe(true);
  });

  it("says a reply is not emailed only when replies, or everything, are muted", () => {
    expect(replyNotEmailedReason({ muted: [...fourOfFive.filter((k) => k !== "reply"), "satisfaction-survey"] })).toBeNull();
    expect(replyNotEmailedReason({ muted: ["reply"] })).not.toBeNull();
    expect(replyNotEmailedReason({ muted: "all" })).toEqual({ setBy: null });
    expect(replyNotEmailedReason(null)).toBeNull();
    expect(replyNotEmailedReason(undefined)).toBeNull();
    const agent = { by: "agent" as const, label: "Ana", at };
    expect(replyNotEmailedReason({ muted: ["reply"], setBy: agent })).toEqual({ setBy: agent });
  });

  it("writes each origin in words, with and without a label", () => {
    const en = (k: string) => translate(k, "en");
    expect(customerNoticesOriginText({ by: "mailbox", label: "abuse@example.com", at }, en)).toBe("Set by the mailbox abuse@example.com when the ticket was created");
    expect(customerNoticesOriginText({ by: "mailbox", at }, en)).toBe("Set by its mailbox when the ticket was created");
    expect(customerNoticesOriginText({ by: "rule", label: " Abuse robots ", at }, en)).toBe("Set by the rule “Abuse robots”");
    expect(customerNoticesOriginText({ by: "rule", label: "", at }, en)).toBe("Set by an email rule");
    expect(customerNoticesOriginText({ by: "agent", label: "Ana", at }, en)).toBe("Last changed by Ana");
    expect(customerNoticesOriginText({ by: "agent", at }, en)).toBe("Last changed on the ticket");
    expect(customerNoticesOriginText({ by: "import", label: "export.zip", at }, en)).toBe("Came with an import");
    expect(customerNoticesOriginText(null, en)).toBeNull();
  });

  it("names no origin for a value it does not know", () => {
    expect(customerNoticesOrigin({ by: "robot" as never, label: "x", at })).toBeNull();
  });
});
