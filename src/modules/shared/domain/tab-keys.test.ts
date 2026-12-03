import { describe, expect, it } from "vitest";
import { tabForKey } from "./tab-keys";

const tabs = ["a", "b", "c"] as const;

describe("tabForKey", () => {
  it("steps with the arrows and wraps around", () => {
    expect(tabForKey("ArrowRight", tabs, "a")).toBe("b");
    expect(tabForKey("ArrowRight", tabs, "c")).toBe("a");
    expect(tabForKey("ArrowLeft", tabs, "a")).toBe("c");
  });

  it("jumps to the ends with Home and End", () => {
    expect(tabForKey("Home", tabs, "c")).toBe("a");
    expect(tabForKey("End", tabs, "a")).toBe("c");
  });

  it("leaves other keys alone", () => {
    expect(tabForKey("Enter", tabs, "a")).toBeNull();
  });
});
