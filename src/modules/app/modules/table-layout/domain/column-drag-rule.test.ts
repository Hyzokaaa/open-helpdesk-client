import { describe, expect, it } from "vitest";
import { columnDragRule } from "./column-drag-rule";

describe("columnDragRule", () => {
  it("moves the column's cells in that table only, leaving row-wide cells alone", () => {
    const rule = columnDragRule({ tableId: "3", index: 2, transform: "translate3d(40px, 0px, 0)", transition: "transform 250ms ease", dragging: false });
    expect(rule).toBe('table[data-layout-id="3"] > tbody > tr > td:nth-child(3):not([colspan]) { transform: translate3d(40px, 0px, 0); transition: transform 250ms ease; position: relative; z-index: 1; }');
  });

  it("draws the dragged column above the others, with its own background and edges", () => {
    const rule = columnDragRule({ tableId: "3", index: 0, transform: "translate3d(-20px, 0px, 0)", dragging: true });
    expect(rule).toContain("td:nth-child(1)");
    expect(rule).toContain("z-index: 2");
    expect(rule).toContain("background-color: var(--color-surface-hover)");
    expect(rule).not.toContain("transition");
  });
});
