import { describe, expect, it } from "vitest";
import type { TicketStatusDto } from "@modules/ticket-status/services/ticket-status.service";
import { boardStatusesOf, canDropOn, groupIntoColumns } from "./board-columns";

function status(id: string, behaviour: TicketStatusDto["behaviour"], position: number, extra: Partial<TicketStatusDto> = {}): TicketStatusDto {
  return { id, behaviour, name: id, color: "blue", position, isDefault: false, isActive: true, isSystem: false, ...extra };
}

const statuses: TicketStatusDto[] = [
  status("open", "open", 0, { isDefault: true }),
  status("pending", "pending", 1, { isDefault: true }),
  status("deploy", "in-progress", 9, { name: "Awaiting deployment" }),
  status("progress", "in-progress", 2, { isDefault: true }),
  status("resolved", "resolved", 4, { isDefault: true }),
  status("discarded", "discarded", 5, { isDefault: true }),
  status("retired", "in-progress", 8, { name: "Old", isActive: false }),
];
const ticket = (id: string, statusId: string, behaviour: string) => ({ id, statusId, status: behaviour });

describe("board columns", () => {
  it("one column per status, by behaviour then position, without discarded", () => {
    expect(boardStatusesOf(statuses, []).map((s) => s.id)).toEqual(["open", "pending", "progress", "deploy", "resolved"]);
  });

  it("a deactivated status only while a card is in it", () => {
    expect(boardStatusesOf(statuses, [ticket("t1", "retired", "in-progress")]).map((s) => s.id))
      .toEqual(["open", "pending", "progress", "retired", "deploy", "resolved"]);
  });

  it("puts each card under its status, and one without a column under its behaviour's default", () => {
    const columns = boardStatusesOf(statuses, []);
    const grouped = groupIntoColumns([ticket("t1", "deploy", "in-progress"), ticket("t2", "unknown", "in-progress")], columns);
    expect(grouped.deploy.map((t) => t.id)).toEqual(["t1"]);
    expect(grouped.progress.map((t) => t.id)).toEqual(["t2"]);
    expect(grouped.open).toEqual([]);
  });

  it("never drops on a deactivated status, and on the queue only who may send tickets there", () => {
    const byId = (id: string) => statuses.find((s) => s.id === id);
    expect(canDropOn(byId("retired"), "in-progress", true)).toBe(false);
    expect(canDropOn(byId("deploy"), "pending", false)).toBe(true);
    expect(canDropOn(byId("open"), "pending", false)).toBe(false);
    expect(canDropOn(byId("open"), "pending", true)).toBe(true);
    expect(canDropOn(byId("open"), "open", false)).toBe(true);
    expect(canDropOn(undefined, "open", true)).toBe(false);
  });
});
