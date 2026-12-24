import { describe, expect, it } from "vitest";
import { isPermissionDenied } from "./permission-denied";

describe("isPermissionDenied", () => {
  it("is a 403 with no code of its own", () => {
    expect(isPermissionDenied({ status: 403, message: "Forbidden" })).toBe(true);
  });

  it("is not a refusal for another reason, another status, or no error", () => {
    expect(isPermissionDenied({ status: 403, errorCode: "ACCOUNT_SUSPENDED" })).toBe(false);
    expect(isPermissionDenied({ status: 500 })).toBe(false);
    expect(isPermissionDenied(undefined)).toBe(false);
    expect(isPermissionDenied(null)).toBe(false);
  });
});
