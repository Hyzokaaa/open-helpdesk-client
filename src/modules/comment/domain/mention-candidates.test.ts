import { describe, expect, it } from "vitest";
import { mentionCandidates, ticketMentionIds } from "./mention-candidates";

const member = (userId: string, firstName: string, role = "agent") => ({ userId, firstName, lastName: "", role });
const team = [member("ana", "Ana"), member("bob", "Bob"), member("eva", "Eva", "admin"), member("carla", "Carla", "user"), member("dani", "Dani", "user")];
const names = (list: { firstName: string }[]) => list.map((m) => m.firstName);

describe("The people the @ popup offers", () => {
  // What the page knows: the ticket's people (customers included) and those its comments name
  const known = team;
  // What the server's staff search answers for "a": already matched there, never customers
  const staffForA = [member("ana", "Ana"), member("eva", "Eva", "admin"), member("zoe", "Zoe")];

  it("offers only the ticket's people before anything is typed, in the ticket's order", () => {
    expect(names(mentionCandidates(known, [member("zoe", "Zoe")], ["eva", "carla", "bob"], ""))).toEqual(["Eva", "Carla", "Bob"]);
  });

  it("puts the ticket's people first while typing, then the team the server found, each once", () => {
    expect(names(mentionCandidates(known, staffForA, ["eva"], "a"))).toEqual(["Eva", "Ana", "Zoe"]);
  });

  it("trusts the server's match, which also looks at the email", () => {
    expect(names(mentionCandidates([], [member("zoe", "Zoe")], [], "zoe.k@"))).toEqual(["Zoe"]);
  });

  it("offers a customer only when they are on the ticket", () => {
    expect(names(mentionCandidates(known, staffForA, [], "a"))).toEqual(["Ana", "Eva", "Zoe"]);
    expect(names(mentionCandidates(known, staffForA, ["carla"], "a"))).toEqual(["Carla", "Ana", "Eva", "Zoe"]);
  });

  it("offers the contacts of the ticket's organization after its people, the team after them", () => {
    // The server sends contacts only for the ticket's organization
    const found = [member("ana", "Ana"), member("dani", "Dani", "user")];
    expect(names(mentionCandidates(known, found, ["carla"], ""))).toEqual(["Carla", "Dani"]);
    expect(names(mentionCandidates(known, found, ["carla"], "a"))).toEqual(["Carla", "Dani", "Ana", "Eva"]);
  });

  it("offers the team when nobody else is on the ticket", () => {
    expect(names(mentionCandidates([], [member("ana", "Ana"), member("bob", "Bob")], [], ""))).toEqual(["Ana", "Bob"]);
    expect(names(mentionCandidates(known, [], [], ""))).toEqual(["Ana", "Bob", "Eva"]);
  });

  it("offers eight at most", () => {
    const many = Array.from({ length: 12 }, (_, i) => member(`u${i}`, `Agent ${i}`));
    expect(mentionCandidates(many, many, [], "agent")).toHaveLength(8);
  });
});

describe("The ticket's people", () => {
  it("ranks the assignee, the requester, the followers and the latest writers, once each and without oneself", () => {
    expect(ticketMentionIds({
      assigneeIds: ["ana"],
      reporterId: "carla",
      followerIds: ["bob", "ana"],
      commentAuthorIds: ["eva", "me", "dani", "eva"],
      selfId: "me",
    })).toEqual(["ana", "carla", "bob", "eva", "dani"]);
  });
});
