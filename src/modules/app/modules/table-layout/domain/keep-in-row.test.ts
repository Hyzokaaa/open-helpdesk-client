import { describe, expect, it } from "vitest";
import { keepInRow } from "./keep-in-row";

const rect = (left: number, width: number) => ({ left, width, right: left + width, top: 0, bottom: 40, height: 40 });
const run = (x: number, y = 7) => keepInRow({
  transform: { x, y, scaleX: 1, scaleY: 1 },
  draggingNodeRect: rect(300, 100),
  containerNodeRect: rect(0, 1000),
} as never);

describe("keepInRow", () => {
  it("moves a header only sideways, within its row", () => {
    expect(run(50)).toMatchObject({ x: 50, y: 0 });
    expect(run(-500).x).toBe(-300);
    expect(run(4000).x).toBe(600);
  });
});
