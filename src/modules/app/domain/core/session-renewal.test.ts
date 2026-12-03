import { describe, expect, it } from "vitest";
import { profileErrorEndsSession, reconnectDelay, renewalFailure } from "./session-renewal";

describe("keeping the session when the server does not answer", () => {
  it("ends it only when the server refuses the renewal", () => {
    expect(renewalFailure(401)).toBe("rejected");
    expect(renewalFailure(403)).toBe("rejected");
    expect(renewalFailure(400)).toBe("rejected");
    expect(renewalFailure(502)).toBe("unavailable");
    expect(renewalFailure(503)).toBe("unavailable");
    expect(renewalFailure(429)).toBe("unavailable");
    expect(renewalFailure(undefined)).toBe("unavailable");
  });

  it("keeps it when the profile cannot load because the server is restarting or unreachable", () => {
    expect(profileErrorEndsSession(401)).toBe(true);
    expect(profileErrorEndsSession(0)).toBe(false);
    expect(profileErrorEndsSession(502)).toBe(false);
    expect(profileErrorEndsSession(500)).toBe(false);
  });

  it("waits longer each time, up to half a minute", () => {
    expect([0, 1, 2, 3, 4, 10].map(reconnectDelay)).toEqual([2000, 4000, 8000, 16000, 30000, 30000]);
  });
});
