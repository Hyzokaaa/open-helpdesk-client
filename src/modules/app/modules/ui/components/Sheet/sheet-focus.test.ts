import { describe, expect, it } from "vitest";
import { initialFocusTarget, SHEET_CLOSE_ATTRIBUTE } from "./sheet-focus";

// No DOM in these tests: a stand-in for the few querySelector calls the helper makes
interface FakeElement { name: string; attrs: string[]; hasAttribute: (a: string) => boolean }
const el = (name: string, ...attrs: string[]): FakeElement => ({ name, attrs, hasAttribute: (a) => attrs.includes(a) });

function content(elements: FakeElement[]): ParentNode {
  return {
    querySelector: () => elements.find((e) => e.attrs.includes("autofocus") || e.attrs.includes("data-autofocus")) ?? null,
    querySelectorAll: () => elements,
  } as unknown as ParentNode;
}

const FOCUSABLE = "button";
const name = (target: HTMLElement | null) => (target as unknown as FakeElement | null)?.name ?? null;

describe("initialFocusTarget", () => {
  it("prefers an element the content marked to take the focus", () => {
    const target = initialFocusTarget(content([el("close", SHEET_CLOSE_ATTRIBUTE), el("name"), el("value", "data-autofocus")]), FOCUSABLE);
    expect(name(target)).toBe("value");
  });

  it("skips the close button, so Enter after opening does not close the sheet", () => {
    expect(name(initialFocusTarget(content([el("close", SHEET_CLOSE_ATTRIBUTE), el("name")]), FOCUSABLE))).toBe("name");
  });

  it("finds nothing when only the close button can take the focus", () => {
    expect(initialFocusTarget(content([el("close", SHEET_CLOSE_ATTRIBUTE)]), FOCUSABLE)).toBeNull();
  });
});
