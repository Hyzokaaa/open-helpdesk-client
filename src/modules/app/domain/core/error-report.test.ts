import { describe, expect, it } from "vitest";
import { errorKindOf, errorReport } from "./error-report";

describe("What the error screen says happened", () => {
  it("is no connection whenever the browser is offline, whatever failed", () => {
    expect(errorKindOf(new Error("anything"), false)).toBe("offline");
  });

  it("is the server out of reach when the app's files or requests got no answer, in every browser", () => {
    expect(errorKindOf(new TypeError("error loading dynamically imported module: https://x/assets/a.js"), true)).toBe("unreachable");
    expect(errorKindOf(new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js"), true)).toBe("unreachable");
    expect(errorKindOf(new TypeError("NetworkError when attempting to fetch resource."), true)).toBe("unreachable");
    expect(errorKindOf(new TypeError("Load failed"), true)).toBe("unreachable");
    expect(errorKindOf(new Error("Network Error"), true)).toBe("unreachable");
  });

  it("is a fault of the app otherwise", () => {
    expect(errorKindOf(new TypeError("Cannot read properties of undefined (reading 'name')"), true)).toBe("app");
    expect(errorKindOf("a thrown string", true)).toBe("app");
  });
});

describe("The technical details to copy", () => {
  const at = { href: "https://help.example.com/tickets/42?code=secret#token", now: new Date("2026-12-08T14:00:00Z"), version: "1.39.0", userAgent: "Firefox/140" };

  it("say what failed, where, when, in which version and browser", () => {
    expect(errorReport(new TypeError("Load failed"), at)).toBe([
      "TypeError: Load failed",
      "Page: https://help.example.com/tickets/42",
      "Time: 2026-12-08T14:00:00.000Z",
      "Version: 1.39.0",
      "Browser: Firefox/140",
    ].join("\n"));
  });

  it("never carry the address's query or fragment, which may hold codes", () => {
    const report = errorReport(new Error("x"), at);
    expect(report).not.toContain("secret");
    expect(report).not.toContain("token");
  });
});
