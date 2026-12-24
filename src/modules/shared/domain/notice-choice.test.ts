import { describe, expect, it } from "vitest";
import {
  TEAM_NOTICE_EVENTS as EVENTS, TEAM_NOTICE_WAYS as WAYS, cleanNoticeChoice, eventsTold, keepingNoticeEvents, noticeChoiceSummary, noticeModeOf, sameNoticeChoice, tellsEverything,
  tellsNothing, waysTold, withNoticeEvent, withNoticeMode, withNoticeWay, withoutNoticeEvents, type NoticeChoice, type TeamNoticeEvent, type TeamNoticeWay,
} from "./notice-choice";
import { CUSTOMER_NOTICE_KINDS, customerChoiceOf, type CustomerNoticeKind } from "./customer-notices";
import { teamChoiceOf } from "./team-notices";

type Choice = NoticeChoice<TeamNoticeEvent, TeamNoticeWay>;
const on: Choice = { muted: [], mutedChannels: [] };

describe("notice choice", () => {
  it("reads as none, all or select", () => {
    expect(noticeModeOf(on, EVENTS, WAYS)).toBe("all");
    expect(noticeModeOf({ muted: [], mutedChannels: ["email"] }, EVENTS, WAYS)).toBe("all");
    expect(noticeModeOf({ muted: ["mention"], mutedChannels: [] }, EVENTS, WAYS)).toBe("select");
    expect(noticeModeOf({ muted: "all", mutedChannels: [] }, EVENTS, WAYS)).toBe("none");
    // Every event off one by one, or every way off, is nobody told
    expect(tellsNothing({ muted: [...EVENTS], mutedChannels: [] }, EVENTS, WAYS)).toBe(true);
    expect(tellsNothing({ muted: [], mutedChannels: [...WAYS] }, EVENTS, WAYS)).toBe(true);
    expect(tellsEverything(on)).toBe(true);
    expect(tellsEverything({ muted: [], mutedChannels: ["rooms"] })).toBe(false);
  });

  it("changes mode keeping what makes sense: the ways, and the events already off when selecting", () => {
    const some: Choice = { muted: ["mention"], mutedChannels: ["email"] };
    expect(withNoticeMode(some, "none", WAYS)).toEqual({ muted: "all", mutedChannels: [] });
    expect(withNoticeMode(some, "all", WAYS)).toEqual({ muted: [], mutedChannels: ["email"] });
    expect(withNoticeMode(some, "select", WAYS)).toEqual(some);
    // Coming from nobody told, every way is on again
    expect(withNoticeMode({ muted: "all", mutedChannels: [] }, "select", WAYS)).toEqual(on);
    expect(withNoticeMode({ muted: [], mutedChannels: [...WAYS] }, "all", WAYS)).toEqual(on);
  });

  it("ticks one event or one way, leaving the rest as they were", () => {
    const withoutMention = withNoticeEvent(on, "mention", false, EVENTS);
    expect(withoutMention.muted).toEqual(["mention"]);
    expect(eventsTold(withoutMention, EVENTS)).not.toContain("mention");
    expect(withNoticeEvent(withoutMention, "mention", true, EVENTS)).toEqual(on);
    const noRooms = withNoticeWay(on, "rooms", false, WAYS);
    expect(noRooms.mutedChannels).toEqual(["rooms"]);
    expect(waysTold(noRooms, WAYS)).toEqual(["inApp", "email", "matrix"]);
    expect(withNoticeWay(noRooms, "rooms", true, WAYS)).toEqual(on);
  });

  it("is saved in order, with nobody told as all and no ways, and compares without order", () => {
    expect(cleanNoticeChoice({ muted: ["mention", "created"], mutedChannels: ["rooms", "inApp"] }, EVENTS, WAYS)).toEqual({ muted: ["created", "mention"], mutedChannels: ["inApp", "rooms"] });
    expect(cleanNoticeChoice({ muted: [], mutedChannels: [...WAYS] }, EVENTS, WAYS)).toEqual({ muted: "all", mutedChannels: [] });
    expect(sameNoticeChoice({ muted: ["mention", "created"], mutedChannels: [] }, { muted: ["created", "mention"], mutedChannels: [] })).toBe(true);
    expect(sameNoticeChoice({ muted: "all", mutedChannels: [] }, on)).toBe(false);
  });

  it("says it in a few words", () => {
    const t = (key: string) => ({ "noticeChoice.summary.none": "None", "noticeChoice.summary.all": "All", "noticeChoice.summary.only": "Only {events}", "noticeChoice.summary.allBut": "All but {events}", "noticeChoice.summary.by": "by: {ways}" }[key] ?? key);
    const say = (choice: Choice) => noticeChoiceSummary(choice, EVENTS, WAYS, (e) => e.toUpperCase(), (w) => w, t);
    expect(say(on)).toBe("All");
    expect(say({ muted: "all", mutedChannels: [] })).toBe("None");
    expect(say({ muted: ["created"], mutedChannels: [] })).toBe("All but created");
    expect(say({ muted: EVENTS.filter((e) => e !== "mention"), mutedChannels: ["inApp", "email", "matrix"] })).toBe("Only mention, by: rooms");
    expect(say({ muted: [], mutedChannels: ["email"] })).toBe("All, by: inapp, matrix, rooms");
  });
});

describe("a ticket's notices as the editor takes them", () => {
  it("shows customer emails muted before the ways existed as what they did: emails, never the app", () => {
    expect(customerChoiceOf({ muted: "all" })).toEqual({ muted: [], mutedChannels: ["email"] });
    expect(customerChoiceOf({ muted: ["received"] })).toEqual({ muted: ["received"], mutedChannels: [] });
    expect(customerChoiceOf({ muted: "all", mutedChannels: [] })).toEqual({ muted: "all", mutedChannels: [] });
    expect(customerChoiceOf(undefined)).toEqual({ muted: [], mutedChannels: [] });
  });

  it("takes the agents' notices as sent, everything on when the server says nothing", () => {
    expect(teamChoiceOf({ muted: ["mention"], mutedChannels: ["rooms"], setBy: { by: "rule", at: "" } })).toEqual({ muted: ["mention"], mutedChannels: ["rooms"] });
    expect(teamChoiceOf(null)).toEqual({ muted: [], mutedChannels: [] });
  });
});

describe("a choice with an event that is not offered (surveys, where the workspace has none)", () => {
  type Saved = NoticeChoice<CustomerNoticeKind, "inApp" | "email">;
  const HIDDEN: CustomerNoticeKind[] = ["satisfaction-survey"];
  const others = CUSTOMER_NOTICE_KINDS.filter((k) => k !== "satisfaction-survey");
  const keep = (saved: Saved, next: Saved, hidden = HIDDEN) => keepingNoticeEvents(saved, next, hidden, CUSTOMER_NOTICE_KINDS);
  const none: Saved = { muted: "all", mutedChannels: [] };
  const all: Saved = { muted: [], mutedChannels: [] };

  it("is shown without it", () => {
    expect(withoutNoticeEvents<CustomerNoticeKind, "email">({ muted: ["reply", "satisfaction-survey"], mutedChannels: ["email"] }, HIDDEN, CUSTOMER_NOTICE_KINDS)).toEqual({ muted: ["reply"], mutedChannels: ["email"] });
    expect(withoutNoticeEvents(none, HIDDEN, CUSTOMER_NOTICE_KINDS)).toEqual(none);
    // Only the hidden one is told: for whoever edits it, nobody is
    expect(withoutNoticeEvents({ muted: others, mutedChannels: ["email"] }, HIDDEN, CUSTOMER_NOTICE_KINDS)).toEqual(none);
    // Offered, it is only one more
    expect(withoutNoticeEvents({ muted: others, mutedChannels: [] }, [], CUSTOMER_NOTICE_KINDS)).toEqual({ muted: others, mutedChannels: [] });
  });

  it("keeps it off when it was, whatever is chosen for the others", () => {
    const off: Saved = { muted: ["satisfaction-survey"], mutedChannels: [] };
    expect(keep(off, { muted: ["reply"], mutedChannels: ["email"] })).toEqual({ muted: ["reply", "satisfaction-survey"], mutedChannels: ["email"] });
    expect(keep(off, all)).toEqual(off);
    expect(keep(none, all)).toEqual(off);
    expect(keep(off, none)).toEqual(none);
  });

  it("keeps it on when it was, also when nobody is told of the others", () => {
    expect(keep(all, { muted: ["reply"], mutedChannels: [] })).toEqual({ muted: ["reply"], mutedChannels: [] });
    expect(keep(all, none)).toEqual({ muted: others, mutedChannels: [] });
    // With its ways, which are not shown then
    expect(keep({ muted: [], mutedChannels: ["email"] }, none)).toEqual({ muted: others, mutedChannels: ["email"] });
    // And from there the others can be told again
    const shown = withoutNoticeEvents<CustomerNoticeKind, "email" | "inApp">({ muted: others, mutedChannels: [] }, HIDDEN, CUSTOMER_NOTICE_KINDS);
    expect(keep({ muted: others, mutedChannels: [] }, withNoticeMode(shown, "select", ["inApp", "email"]))).toEqual(all);
  });

  it("changes nothing when every event is offered", () => {
    for (const next of [none, all, { muted: ["reply"], mutedChannels: ["email"] } as Saved]) expect(keep(all, next, [])).toEqual(next);
  });
});
