import { describe, expect, it } from "vitest";
import {
  EMPTY_TABLE_LAYOUT, arrangeColumns, visibleColumns, moveColumn, resizeColumn, toggleColumn,
  hasFixedWidths, columnWidth, isCustomized, FALLBACK_COLUMN_WIDTH, MIN_COLUMN_WIDTH,
} from "./table-layout";

const cols = [{ key: "number" }, { key: "subject", hideable: false }, { key: "status" }, { key: "created" }];
const keys = (list: { key: string }[]) => list.map((c) => c.key);

describe("table layout", () => {
  it("keeps the app's order until the person moves something", () => {
    expect(keys(arrangeColumns(cols, EMPTY_TABLE_LAYOUT))).toEqual(["number", "subject", "status", "created"]);
  });

  it("follows the saved order and puts a column it never saw after the one before it in the app", () => {
    const layout = { ...EMPTY_TABLE_LAYOUT, order: ["status", "number", "subject", "gone"] };
    expect(keys(arrangeColumns(cols, layout))).toEqual(["status", "created", "number", "subject"]);
    const withNew = [cols[0], { key: "org" }, ...cols.slice(1)];
    expect(keys(arrangeColumns(withNew, layout))).toEqual(["status", "created", "number", "org", "subject"]);
  });

  it("moves a column where it is dropped", () => {
    const moved = moveColumn(EMPTY_TABLE_LAYOUT, keys(cols), "created", "number");
    expect(moved.order).toEqual(["created", "number", "subject", "status"]);
    expect(moveColumn(EMPTY_TABLE_LAYOUT, keys(cols), "created", "created")).toBe(EMPTY_TABLE_LAYOUT);
  });

  it("hides and shows columns, never one that cannot be hidden, and never all of them", () => {
    let layout = toggleColumn(EMPTY_TABLE_LAYOUT, "status");
    expect(keys(visibleColumns(cols, layout))).toEqual(["number", "subject", "created"]);
    layout = { ...layout, hidden: ["number", "subject", "status", "created"] };
    expect(keys(visibleColumns(cols, layout))).toEqual(["subject"]);
    expect(keys(visibleColumns([{ key: "a" }], { ...layout, hidden: ["a"] }))).toEqual(["a"]);
    expect(toggleColumn(toggleColumn(EMPTY_TABLE_LAYOUT, "status"), "status").hidden).toEqual([]);
  });

  it("fixes every column at its width on screen with the first resize, then changes only the one dragged", () => {
    const first = resizeColumn(EMPTY_TABLE_LAYOUT, "subject", 400, { number: 90, subject: 300, status: 120.4, created: 140 });
    expect(first.widths).toEqual({ number: 90, subject: 400, status: 120, created: 140 });
    const second = resizeColumn(first, "status", 10, { number: 1, subject: 1, status: 1, created: 1 });
    expect(second.widths).toEqual({ number: 90, subject: 400, status: MIN_COLUMN_WIDTH, created: 140 });
    expect(hasFixedWidths(second, ["number"])).toBe(true);
  });

  it("gives a column shown again or new the fallback width in a fixed table", () => {
    const layout = resizeColumn(EMPTY_TABLE_LAYOUT, "status", 200);
    expect(columnWidth(layout, "status")).toBe(200);
    expect(columnWidth(layout, "created")).toBe(FALLBACK_COLUMN_WIDTH);
    expect(hasFixedWidths(EMPTY_TABLE_LAYOUT, keys(cols))).toBe(false);
  });

  it("tells whether there is anything to reset", () => {
    expect(isCustomized(EMPTY_TABLE_LAYOUT)).toBe(false);
    expect(isCustomized(toggleColumn(EMPTY_TABLE_LAYOUT, "status"))).toBe(true);
  });
});
