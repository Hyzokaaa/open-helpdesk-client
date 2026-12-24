import { describe, expect, it } from "vitest";
import { asksToConfirm } from "./workspace-opening";

describe("asksToConfirm", () => {
  it("only for the server asking to agree to something first", () => {
    expect(asksToConfirm({ message: "", status: 409, errorCode: "WORKSPACE_CONFIRMATION_REQUIRED", details: {} })).toBe(true);
    expect(asksToConfirm({ message: "", status: 409 })).toBe(false);
    expect(asksToConfirm({ message: "", status: 403, errorCode: "READ_ONLY" })).toBe(false);
    expect(asksToConfirm(undefined)).toBe(false);
  });
});
