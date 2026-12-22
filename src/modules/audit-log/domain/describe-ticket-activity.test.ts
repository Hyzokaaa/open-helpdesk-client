import { describe, expect, it } from "vitest";
import { describeTicketActivity } from "./describe-ticket-activity";

const t = (key: string) => key.split(".").pop()!;
const added = (metadata: Record<string, unknown>) => describeTicketActivity({ action: "participant-added", metadata }, t);

describe("describeTicketActivity, followers", () => {
  it("names who was added by hand, without the email", () => {
    expect(added({ target: "Sara Test (sara@acme.test)", role: "follower" })).toBe("addedParticipant Sara Test asFollower");
  });

  it("says the author started following when they commented", () => {
    expect(added({ target: "Ana Test (ana@acme.test)", role: "follower", reason: "comment" })).toBe("startedFollowing");
  });

  it("says why when a mention or a transfer offer added them", () => {
    expect(added({ target: "Sara Test (sara@acme.test)", role: "follower", reason: "mention" })).toBe("addedParticipant Sara Test asFollower byMention");
    expect(added({ target: "Leo Test (leo@acme.test)", role: "follower", reason: "transfer-request" })).toBe("addedParticipant Leo Test asFollower byTransferRequest");
  });
});

describe("describeTicketActivity, statuses", () => {
  const tEnum = (_: string, value: string) => value.toUpperCase();
  const names: Record<string, string> = { deploy: "Awaiting deployment" };
  const changed = { action: "ticket-status-changed", metadata: { before: { status: "in-progress" }, after: { status: "in-progress" }, beforeStatusId: "progress", afterStatusId: "deploy" } };

  it("names the workspace statuses the entry kept, and the rest by behaviour", () => {
    expect(describeTicketActivity(changed, t, tEnum, (id) => names[id])).toBe("statusChanged IN-PROGRESS → Awaiting deployment");
  });

  it("reads an entry from before the workspace statuses by behaviour", () => {
    const old = { action: "ticket-status-changed", metadata: { before: { status: "open" }, after: { status: "pending" } } };
    expect(describeTicketActivity(old, t, tEnum, (id) => names[id])).toBe("statusChanged OPEN → PENDING");
  });

  it("names a status deleted since by the name the entry kept, and says the settings moved it", () => {
    const moved = { action: "ticket-status-changed", metadata: {
      before: { status: "in-progress" }, after: { status: "in-progress" },
      beforeStatusId: "gone", afterStatusId: "deploy", beforeStatusName: "Testing", afterStatusName: "Old name", reason: "status-deleted",
    } };
    expect(describeTicketActivity(moved, t, tEnum, (id) => names[id])).toBe("statusChanged Testing → Awaiting deployment · status-deleted");
  });

  it("says when a customer's reply moved it, and leaves out reasons it does not know", () => {
    const reply = { action: "ticket-status-changed", metadata: { before: { status: "waiting" }, after: { status: "in-progress" }, reason: "customer-reply" } };
    expect(describeTicketActivity(reply, t, tEnum)).toBe("statusChanged WAITING → IN-PROGRESS · customer-reply");
    const strict = (key: string) => (key.startsWith("auditLog.feed.statusReason.") ? key : t(key));
    expect(describeTicketActivity({ ...reply, metadata: { ...reply.metadata, reason: "unknown" } }, strict, tEnum)).toBe("statusChanged WAITING → IN-PROGRESS");
  });
});

describe("describeTicketActivity, customer emails", () => {
  const changed = (before: unknown, after: unknown) =>
    describeTicketActivity({ action: "ticket-customer-notices-changed", metadata: { before: { muted: before, setBy: { by: "mailbox", label: "a@x.test" } }, after: { muted: after, setBy: { by: "agent", label: "Ana" } } } }, t);

  it("says which customer emails were off before and after, not who set them", () => {
    expect(changed(["reply"], ["reply", "reopened"])).toBe("customerNoticesChanged: reply → reply, reopened");
    expect(changed("all", [])).toBe("customerNoticesChanged: allCustomerEmails → —");
  });

  it("falls back to the plain sentence without before and after", () => {
    expect(describeTicketActivity({ action: "ticket-customer-notices-changed", metadata: {} }, t)).toBe("customerNoticesChanged");
  });
});

describe("describeTicketActivity, agent notices", () => {
  const changed = (after: unknown) => describeTicketActivity({ action: "ticket-team-notices-changed", metadata: { before: { muted: "all", mutedChannels: [] }, after } }, t);

  it("tells turning everything on apart from any other change", () => {
    expect(changed({ muted: [], mutedChannels: [] })).toBe("teamNoticesOn");
    expect(changed({ muted: [], mutedChannels: ["email"] })).toBe("teamNoticesChanged");
    expect(changed({ muted: ["mention"], mutedChannels: [] })).toBe("teamNoticesChanged");
    expect(describeTicketActivity({ action: "ticket-team-notices-changed", metadata: {} }, t)).toBe("teamNoticesChanged");
  });
});

describe("describeTicketActivity, a department that left out whoever asked for it", () => {
  const texts: Record<string, string> = {
    "auditLog.feed.skippedRequesterSelf": "not to {name}, who asked",
    "auditLog.feed.skippedRequester": "not to {name}: {requester} asked",
    "auditLog.feed.assigneesAdded": "added",
    "auditLog.feed.byDepartment": "by department",
  };
  const tt = (key: string) => texts[key] ?? key;
  const assigned = (metadata: Record<string, unknown>) => describeTicketActivity({ action: "ticket-assigned", metadata }, tt);

  it("says it was not given to the requester, alone when it went to nobody", () => {
    expect(assigned({ reason: "department", skippedForRequester: "Ana Test (ana@acme.test)", requester: "Ana Test (ana@acme.test)" })).toBe("not to Ana Test, who asked");
  });

  it("after who got it, and names the team left out and who asked", () => {
    expect(assigned({ reason: "department", added: "Bob Test (bob@acme.test)", skippedForRequester: "Level 1 (team)", requester: "Ana Test (ana@acme.test)" }))
      .toBe("added Bob Test by department · not to Level 1: Ana Test asked");
  });
});
