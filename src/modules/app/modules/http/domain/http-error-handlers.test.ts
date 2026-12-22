import { describe, expect, it } from "vitest";
import { registerHttpErrorHandler, runHttpErrorHandlers, type HttpErrorInfo } from "./http-error-handlers";

const info: HttpErrorInfo = { status: 403, data: { errorCode: "X" }, url: "/a", method: "post", silent: false };

describe("HTTP error handlers of extensions", () => {
  it("is not handled when nobody registered a handler", () => {
    expect(runHttpErrorHandlers(info)).toBe(false);
  });

  it("is handled when a handler says it told the person, and stops once removed", () => {
    const remove = registerHttpErrorHandler((e) => e.data?.errorCode === "X");
    expect(runHttpErrorHandlers(info)).toBe(true);
    expect(runHttpErrorHandlers({ ...info, data: {} })).toBe(false);
    remove();
    expect(runHttpErrorHandlers(info)).toBe(false);
  });

  it("ignores a handler that throws", () => {
    const remove = registerHttpErrorHandler(() => { throw new Error("bug"); });
    expect(runHttpErrorHandlers(info)).toBe(false);
    remove();
  });
});
