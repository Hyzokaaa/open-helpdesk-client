import { describe, expect, it } from "vitest";
import { buildTicketTimeline, ruleEffectsOf, type TimelineActivity } from "./build-ticket-timeline";

const at = (minutes: number) => new Date(Date.UTC(2026, 9, 12, 9, 0) + minutes * 60_000).toISOString();
const act = (id: string, action: string, userId: string | null, minutes: number, extra: Partial<TimelineActivity> = {}): TimelineActivity =>
  ({ id, action, userId, createdAt: at(minutes), ...extra });

const ticket = { reporterId: "carla", createdAt: at(0) };

describe("reopens in the timeline", () => {
  it("get a card of their own, never joined to nearby changes", () => {
    const at = (m: number) => new Date(Date.UTC(2026, 8, 19, 9, m)).toISOString();
    const timeline = buildTicketTimeline({
      ticket: { reporterId: "maria", createdAt: at(0) },
      comments: [],
      files: [],
      activity: [
        { id: "a1", action: "ticket-updated", userId: "stephen", createdAt: at(10) },
        { id: "a2", action: "ticket-reopened", userId: "stephen", createdAt: at(11), metadata: { reason: "other" } },
        { id: "a3", action: "ticket-updated", userId: "stephen", createdAt: at(12) },
      ],
    });
    expect(timeline.map((e) => e.kind)).toEqual(["opening", "changes", "reopened", "changes"]);
  });
});

describe("buildTicketTimeline", () => {
  it("leaves using the AI out of the activity: it is in the audit log, and nothing in the ticket changed", () => {
    const timeline = buildTicketTimeline({
      ticket,
      comments: [],
      files: [],
      activity: [
        act("a1", "ticket-created", "carla", 0),
        act("a2", "ai-text-improved", "stephen", 5),
        act("a3", "ai-result-shared", "stephen", 6),
        act("a4", "ai-text-translated", "stephen", 7),
        act("a5", "ai-result-removed", "stephen", 8),
      ],
    });
    expect(timeline.map((e) => e.kind)).toEqual(["opening"]);
  });

  it("opens with the ticket, with the files it came with and how it arrived", () => {
    const [opening] = buildTicketTimeline({
      ticket,
      comments: [],
      files: [{ id: "f1", commentId: null, createdAt: at(0), uploadedBy: { id: "carla" } }],
      activity: [act("a1", "ticket-created", "carla", 0, { source: "email" })],
    });
    expect(opening).toMatchObject({ kind: "opening", authorId: "carla", via: "email" });
    expect(opening.kind === "opening" && opening.files.map((f) => f.id)).toEqual(["f1"]);
  });

  it("tells which email rules shaped the ticket right after the opening, with what each did", () => {
    const [opening, rules] = buildTicketTimeline({
      ticket,
      comments: [],
      files: [],
      activity: [act("a1", "ticket-created", "carla", 0, { source: "email", metadata: {
        rulesChecked: 4,
        rules: [{ id: "r1", name: "Automated senders", actions: ["add-tags", "set-status"], statusId: "st-1", stopped: true }],
        ruleEffects: { notified: ["u1"] },
      } })],
    });
    expect(opening.kind).toBe("opening");
    expect(rules).toEqual({
      kind: "rules", at: opening.at, checked: 4,
      rules: [{ name: "Automated senders", actions: ["add-tags", "set-status"], statusId: "st-1", stopped: true }],
      ruleEffects: { participants: 0, notified: 1, emailsStoppedBy: null, skippedActions: [], teamSilencedBy: null, teamSilenced: null, confirmationStoppedBy: null, unassignedStatus: null },
    });
  });

  it("says when rules were checked and none matched", () => {
    const [, rules] = buildTicketTimeline({ ticket, comments: [], files: [], activity: [act("a1", "ticket-created", "carla", 0, { source: "email", metadata: { rulesChecked: 3 } })] });
    expect(rules).toMatchObject({ kind: "rules", checked: 3, rules: [] });
  });

  it("says which agent forwarded the email that opened it, the customer still its author", () => {
    const [opening] = buildTicketTimeline({ ticket, comments: [], files: [], activity: [act("a1", "ticket-created", "ana", 0, { source: "email", metadata: { forwarded: true, reporterId: "carla" } })] });
    expect(opening).toMatchObject({ kind: "opening", authorId: "carla", via: "email", forwardedBy: "ana" });
    const [plain] = buildTicketTimeline({ ticket, comments: [], files: [], activity: [act("a1", "ticket-created", "carla", 0, { source: "email", metadata: {} })] });
    expect(plain).not.toHaveProperty("forwardedBy");
  });

  it("names the rules of older tickets, which kept no more than that, and adds no entry without rules", () => {
    const [, rules] = buildTicketTimeline({ ticket, comments: [], files: [], activity: [act("a1", "ticket-created", "carla", 0, { source: "email", metadata: { rules: [{ id: "r1", name: "Contoso" }, { name: 3 }] } })] });
    expect(rules).toMatchObject({ kind: "rules", checked: null, rules: [{ name: "Contoso", actions: [], statusId: null, stopped: false }] });
    expect(buildTicketTimeline({ ticket, comments: [], files: [], activity: [act("a1", "ticket-created", "carla", 0, { source: "email", metadata: {} })] })).toHaveLength(1);
  });

  it("tells what the rules did besides setting fields, ignoring what is not shaped as expected", () => {
    expect(ruleEffectsOf({ ruleEffects: { participants: ["a", "b"], notified: ["c"], emailsStopped: { id: "r1", name: "Robots" }, teamSilenced: { id: "r2", name: "3CX" }, unassignedWork: { statusId: "s", statusName: "In progress" } } }))
      .toEqual({ participants: 2, notified: 1, emailsStoppedBy: "Robots", skippedActions: [], teamSilencedBy: "3CX", teamSilenced: { muted: ["created"], mutedChannels: [] }, confirmationStoppedBy: null, unassignedStatus: "In progress" });
    expect(ruleEffectsOf({ rules: [] })).toEqual({ participants: 0, notified: 0, emailsStoppedBy: null, skippedActions: [], teamSilencedBy: null, teamSilenced: null, confirmationStoppedBy: null, unassignedStatus: null });
    expect(ruleEffectsOf({ ruleEffects: { participants: "x", emailsStopped: { name: 3 }, skippedActions: "x", teamSilenced: "3CX" } })).toEqual({ participants: 0, notified: 0, emailsStoppedBy: null, skippedActions: [], teamSilencedBy: null, teamSilenced: null, confirmationStoppedBy: null, unassignedStatus: null });
  });

  it("tells what the rule turned off for the agents, and a confirmation held back", () => {
    const effects = ruleEffectsOf({ ruleEffects: {
      teamSilenced: { id: "r1", name: "Alerts", muted: ["customer-reply", "paged"], mutedChannels: ["inApp", "email", "matrix", "sms"] },
      customerMuted: { id: "r1", name: "Alerts", muted: ["received"] },
    } });
    expect(effects).toMatchObject({ teamSilencedBy: "Alerts", teamSilenced: { muted: ["customer-reply"], mutedChannels: ["inApp", "email", "matrix"] }, confirmationStoppedBy: "Alerts" });
    expect(ruleEffectsOf({ ruleEffects: { teamSilenced: { id: "r1", name: "Quiet", muted: "all", mutedChannels: [] } } }).teamSilenced).toEqual({ muted: "all", mutedChannels: [] });
    // One saved before the events existed kept only the new ticket notice from them
    expect(ruleEffectsOf({ ruleEffects: { teamSilenced: { id: "r1", name: "3CX" } } }).teamSilenced).toEqual({ muted: ["created"], mutedChannels: [] });
  });

  it("interleaves comments and changes by time, leaving out what the comments already tell", () => {
    const timeline = buildTicketTimeline({
      ticket,
      comments: [{ id: "c1", authorId: "ana", createdAt: at(30) }, { id: "c2", authorId: "carla", createdAt: at(90) }],
      files: [{ id: "f2", commentId: "c1", createdAt: at(30), uploadedBy: { id: "ana" } }],
      activity: [
        act("a1", "ticket-created", "carla", 0),
        act("a2", "ticket-assigned", "ana", 10),
        act("a3", "comment-created", "ana", 30),
        act("a4", "ticket-status-changed", "ana", 60),
        act("a5", "attachment-uploaded", "ana", 30),
      ],
    });
    expect(timeline.map((e) => e.kind)).toEqual(["opening", "changes", "comment", "changes", "comment"]);
    const comment = timeline[2];
    expect(comment.kind === "comment" && comment.files.map((f) => f.id)).toEqual(["f2"]);
  });

  it("joins changes by the same person a few minutes apart into one line", () => {
    const timeline = buildTicketTimeline({
      ticket,
      comments: [],
      files: [],
      activity: [
        act("a1", "ticket-assigned", "ana", 5),
        act("a2", "ticket-status-changed", "ana", 6),
        act("a3", "ticket-updated", "ana", 14),
        act("a4", "participant-added", "sara", 15),
        act("a5", "ticket-updated", "ana", 40),
      ],
    });
    const lines = timeline.filter((e) => e.kind === "changes").map((e) => e.kind === "changes" && e.items.map((i) => i.id));
    expect(lines).toEqual([["a1", "a2", "a3"], ["a4"], ["a5"]]);
  });

  it("does not join changes across a comment", () => {
    const timeline = buildTicketTimeline({
      ticket,
      comments: [{ id: "c1", authorId: "carla", createdAt: at(6) }],
      files: [],
      activity: [act("a1", "ticket-assigned", "ana", 5), act("a2", "ticket-status-changed", "ana", 7)],
    });
    expect(timeline.map((e) => e.kind)).toEqual(["opening", "changes", "comment", "changes"]);
  });

  it("shows a file added to the ticket later as its own entry, with who added it", () => {
    const timeline = buildTicketTimeline({
      ticket,
      comments: [],
      files: [
        { id: "late1", commentId: null, createdAt: at(120), uploadedBy: { id: "ana" } },
        { id: "late2", commentId: null, createdAt: at(121), uploadedBy: { id: "ana" } },
      ],
      activity: [],
    });
    expect(timeline[1]).toMatchObject({ kind: "files", authorId: "ana" });
    expect(timeline[1].kind === "files" && timeline[1].files.map((f) => f.id)).toEqual(["late1", "late2"]);
  });
});
