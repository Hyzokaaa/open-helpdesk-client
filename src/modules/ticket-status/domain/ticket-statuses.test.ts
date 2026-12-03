import { describe, expect, it } from "vitest";
import type { TicketStatusDto } from "../services/ticket-status.service";
import {
  BEHAVIOUR_ORDER,
  deactivateBlocker,
  deleteBlocker,
  groupByBehaviour,
  isNameTaken,
  moveTargets,
  moveWithinBehaviour,
  defaultStatusOf,
  filterableStatuses,
  statusColorHex,
  statusOf,
  statusesFor,
  ticketStatusLabel,
} from "./ticket-statuses";

function status(id: string, behaviour: TicketStatusDto["behaviour"], position: number, extra: Partial<TicketStatusDto> = {}): TicketStatusDto {
  return { id, behaviour, name: id, color: "blue", position, isDefault: false, isActive: true, isSystem: false, ...extra };
}

// The seeded five (waiting is not listed yet) plus two of the workspace's own
const statuses: TicketStatusDto[] = [
  status("open", "open", 0, { isDefault: true, isSystem: true, name: "Abierto", nameLanguage: "es", translations: { en: "Open", es: "Abierto" } }),
  status("pending", "pending", 1, { isDefault: true, isSystem: true }),
  status("progress", "in-progress", 2, { isDefault: true, isSystem: true }),
  status("resolved", "resolved", 4, { isDefault: true, isSystem: true }),
  status("discarded", "discarded", 5, { isDefault: true, isSystem: true }),
  status("deploy", "in-progress", 6, { name: "Awaiting deployment" }),
  status("shipped", "resolved", 7, { name: "Deployed", isActive: false }),
];

describe("ticket statuses", () => {
  it("reads a status in each person's language when it has a name there, else as written", () => {
    const t = (key: string) => key;
    expect(ticketStatusLabel(statuses[0], t, "en")).toBe("Open");
    expect(ticketStatusLabel(statuses[0], t, "en-GB")).toBe("Open");
    expect(ticketStatusLabel(statuses[0], t, "es")).toBe("Abierto");
    // A language it has no name in reads the name as written
    expect(ticketStatusLabel(statuses[0], t, "fr")).toBe("Abierto");
    expect(ticketStatusLabel(statuses[5], t, "es")).toBe("Awaiting deployment");
  });

  it("names a status not known yet by its behaviour, in the reader's language", () => {
    const t = (key: string) => (key === "enum.status.open" ? "Open" : key);
    expect(ticketStatusLabel(statusOf({ status: "open", statusId: "gone" }, new Map()), t, "en")).toBe("Open");
  });

  it("groups statuses under each behaviour shown, in order and by position", () => {
    const groups = groupByBehaviour([...statuses].reverse());
    expect(groups.map((g) => g.behaviour)).toEqual(BEHAVIOUR_ORDER);
    expect(groups.find((g) => g.behaviour === "in-progress")!.statuses.map((s) => s.id)).toEqual(["progress", "deploy"]);
    expect(BEHAVIOUR_ORDER.indexOf("waiting")).toBe(BEHAVIOUR_ORDER.indexOf("in-progress") + 1);
  });

  it("moves a status among those of its behaviour, leaving the rest in place", () => {
    expect(moveWithinBehaviour(statuses, "deploy", -1)).toEqual(["open", "pending", "deploy", "resolved", "discarded", "progress", "shipped"]);
    expect(moveWithinBehaviour(statuses, "progress", 1)).toEqual(["open", "pending", "deploy", "resolved", "discarded", "progress", "shipped"]);
  });

  it("does not move a status past the first or last of its behaviour", () => {
    expect(moveWithinBehaviour(statuses, "progress", -1)).toBeNull();
    expect(moveWithinBehaviour(statuses, "deploy", 1)).toBeNull();
    expect(moveWithinBehaviour(statuses, "open", 1)).toBeNull();
    expect(moveWithinBehaviour(statuses, "missing", 1)).toBeNull();
  });

  it("offers as destinations only the other active statuses of the same behaviour, the default first", () => {
    expect(moveTargets(statuses, statuses[5]).map((s) => s.id)).toEqual(["progress"]);
    expect(moveTargets(statuses, statuses[6]).map((s) => s.id)).toEqual(["resolved"]);
  });

  it("says why a status cannot be deactivated or deleted", () => {
    expect(deactivateBlocker(statuses, statuses[0])).toBe("ticketStatuses.cannotDeactivateDefault");
    expect(deactivateBlocker(statuses, statuses[5])).toBeNull();
    const lonely = status("only", "open", 9, { isActive: true });
    expect(deactivateBlocker([lonely, status("open", "open", 0, { isActive: false })], lonely)).toBe("ticketStatuses.cannotDeactivateLast");
    expect(deleteBlocker(statuses[0])).toBe("ticketStatuses.cannotDeleteSystem");
    expect(deleteBlocker(status("mine", "open", 9, { isDefault: true }))).toBe("ticketStatuses.cannotDeleteDefault");
    expect(deleteBlocker(statuses[5])).toBeNull();
  });

  it("finds a name already taken, ignoring case, spaces and its own", () => {
    expect(isNameTaken(statuses, " deployed ")).toBe(true);
    expect(isNameTaken(statuses, "Deployed", "shipped")).toBe(false);
    expect(isNameTaken(statuses, "Open")).toBe(false);
    expect(isNameTaken(statuses, "  ")).toBe(false);
  });

  it("shows an unknown colour as gray", () => {
    expect(statusColorHex("blue")).toBe("#3b82f6");
    expect(statusColorHex("#123456")).toBe(statusColorHex("gray"));
  });

  it("shows a ticket in its workspace status, or as its behaviour until the statuses load", () => {
    const byId = new Map(statuses.map((s) => [s.id, s]));
    expect(statusOf({ status: "in-progress", statusId: "deploy" }, byId).name).toBe("Awaiting deployment");
    expect(statusOf({ status: "resolved", statusId: "x" }, new Map())).toMatchObject({ id: "x", name: null, behaviour: "resolved", color: "green" });
  });

  it("offers the active statuses of the behaviours allowed, in behaviour order, and keeps the ticket's own", () => {
    expect(statusesFor(statuses, ["resolved", "in-progress"]).map((s) => s.id)).toEqual(["progress", "deploy", "resolved"]);
    // "Deployed" is deactivated: only listed for the ticket that has it
    expect(statusesFor(statuses, ["resolved"], "shipped").map((s) => s.id)).toEqual(["resolved", "shipped"]);
  });

  it("finds the default status of a behaviour", () => {
    expect(defaultStatusOf(statuses, "in-progress")?.id).toBe("progress");
  });

  it("filters by a deactivated status only while tickets are on it, or when the count is unknown", () => {
    const counted = (count: number) => statuses.map((s) => (s.id === "shipped" ? { ...s, ticketCount: count } : s));
    expect(filterableStatuses(counted(0)).map((s) => s.id)).not.toContain("shipped");
    expect(filterableStatuses(counted(3)).map((s) => s.id)).toContain("shipped");
    expect(filterableStatuses(statuses).map((s) => s.id)).toContain("shipped");
  });
});
