import { describe, expect, it } from "vitest";
import { translate, type TranslationKey } from "@modules/app/i18n/translations";
import { canResumeSincePaused, customFromInstant, customInstant, customReadFromProblem, readFromHint, readFromHintText, readFromInstant, readFromOptions, readFromWarning, readsBackInTime, resumeRequest } from "./mailbox-read-from";

// A local moment: the options are worked out in this browser's time zone, whatever it is
const now = new Date(2026, 10, 28, 10, 15, 30);
const DAY = 24 * 60 * 60 * 1000;

describe("readFromOptions", () => {
  it("offers Now first when adding, and Everything last", () => {
    expect(readFromOptions("add")).toEqual(["now", "today", "last-7-days", "last-30-days", "custom", "everything"]);
  });

  it("keeps the saved moment first when editing", () => {
    expect(readFromOptions("edit")[0]).toBe("keep");
  });

  it("offers Since it was paused first when resuming a mailbox that read before its pause, and always Keep as it is", () => {
    const options = readFromOptions("resume", { pausedAt: "2026-11-20T08:00:00Z", lastSyncAt: "2026-11-20T07:58:00Z" });
    expect(options.slice(0, 2)).toEqual(["since-paused", "keep"]);
  });

  it("keeps the moment by default for a mailbox that never read (created paused, imported) or whose pause time is unknown", () => {
    for (const paused of [
      { pausedAt: "2026-11-20T08:00:00Z", lastSyncAt: null },
      { pausedAt: null, lastSyncAt: "2026-11-20T07:58:00Z" },
      { pausedAt: null, lastSyncAt: null },
      undefined,
    ]) {
      const options = readFromOptions("resume", paused);
      expect(options[0]).toBe("keep");
      expect(options).not.toContain("since-paused");
    }
  });
});

describe("canResumeSincePaused", () => {
  it("needs both when it was paused and a read before it", () => {
    expect(canResumeSincePaused({ pausedAt: "a", lastSyncAt: "b" })).toBe(true);
    expect(canResumeSincePaused({ pausedAt: "a" })).toBe(false);
    expect(canResumeSincePaused({ lastSyncAt: "b" })).toBe(false);
    expect(canResumeSincePaused()).toBe(false);
  });
});

describe("readFromWarning", () => {
  const now = new Date("2026-11-29T10:00:00Z");
  it("warns of many tickets when the whole folder is read, chosen or kept because nothing was saved", () => {
    expect(readFromWarning("everything", readFromHint("everything", now))).toBe("everything");
    expect(readFromWarning("keep", readFromHint("keep", now, { saved: null }))).toBe("everything");
  });
  it("warns of emails about old tickets for any other read back in time", () => {
    expect(readFromWarning("last-7-days", readFromHint("last-7-days", now))).toBe("old");
    expect(readFromWarning("keep", readFromHint("keep", now, { saved: "2026-11-01T00:00:00Z" }))).toBeNull();
  });
  it("says nothing when only new emails are read", () => {
    expect(readFromWarning("now", readFromHint("now", now))).toBeNull();
    expect(readFromWarning("since-paused", readFromHint("since-paused", now))).toBeNull();
  });
});

describe("readsBackInTime", () => {
  it("is true for every option that reads emails already in the folder", () => {
    expect(["today", "last-7-days", "last-30-days", "custom", "everything"].every((o) => readsBackInTime(o as never))).toBe(true);
    expect(readsBackInTime("now")).toBe(false);
    expect(readsBackInTime("keep")).toBe(false);
    expect(readsBackInTime("since-paused")).toBe(false);
  });
});

describe("resumeRequest", () => {
  it("asks the server for Since it was paused instead of sending the pause time", () => {
    expect(resumeRequest("since-paused", now)).toEqual({ sincePaused: true });
  });

  it("sends nothing to keep the moment, null for everything, and the instant for the rest", () => {
    expect(resumeRequest("keep", now)).toEqual({});
    expect(resumeRequest("everything", now)).toEqual({ readFrom: null });
    expect(resumeRequest("now", now)).toEqual({ readFrom: now.toISOString() });
    expect(resumeRequest("custom", now, { custom: { date: "2026-11-20", time: "09:30" } })).toEqual({ readFrom: new Date(2026, 10, 20, 9, 30).toISOString() });
  });
});

describe("readFromInstant", () => {
  it("sends the moment itself for Now", () => {
    expect(readFromInstant("now", now)).toBe(now.toISOString());
  });

  it("sends today's local midnight for Today", () => {
    const iso = readFromInstant("today", now)!;
    const local = new Date(iso);
    expect([local.getFullYear(), local.getMonth(), local.getDate(), local.getHours(), local.getMinutes()]).toEqual([2026, 10, 28, 0, 0]);
    expect(iso).toBe(new Date(2026, 10, 28).toISOString());
  });

  it("goes back 7 and 30 days from now", () => {
    expect(new Date(readFromInstant("last-7-days", now)!).getTime()).toBe(now.getTime() - 7 * DAY);
    expect(new Date(readFromInstant("last-30-days", now)!).getTime()).toBe(now.getTime() - 30 * DAY);
  });

  it("sends null for everything in the folder, and nothing to keep the saved moment", () => {
    expect(readFromInstant("everything", now)).toBeNull();
    expect(readFromInstant("keep", now)).toBeUndefined();
  });

  it("sends no instant for Since it was paused: the server works it out", () => {
    expect(readFromInstant("since-paused", now)).toBeUndefined();
  });

  it("turns a typed date and time into that local moment", () => {
    const iso = readFromInstant("custom", now, { custom: { date: "2026-11-20", time: "09:30" } })!;
    expect(iso).toBe(new Date(2026, 10, 20, 9, 30).toISOString());
  });

  it("reads a date without a time as its midnight", () => {
    expect(readFromInstant("custom", now, { custom: { date: "2026-11-20", time: "" } })).toBe(new Date(2026, 10, 20).toISOString());
  });

  it("sends nothing for a typed moment that is missing, not a date, or still to come", () => {
    expect(readFromInstant("custom", now, { custom: { date: "", time: "" } })).toBeUndefined();
    expect(readFromInstant("custom", now, { custom: { date: "2026-02-31", time: "10:00" } })).toBeUndefined();
    expect(readFromInstant("custom", now, { custom: { date: "2026-11-29", time: "00:00" } })).toBeUndefined();
    expect(readFromInstant("custom", now)).toBeUndefined();
  });
});

describe("customReadFromProblem", () => {
  it("says what is wrong with the typed moment", () => {
    expect(customReadFromProblem({ date: "", time: "10:00" }, now)).toBe("missing");
    expect(customReadFromProblem({ date: "2026-02-31", time: "" }, now)).toBe("invalid");
    expect(customReadFromProblem({ date: "2026-11-20", time: "25:00" }, now)).toBe("invalid");
    expect(customReadFromProblem({ date: "2026-11-28", time: "10:16" }, now)).toBe("future");
    expect(customReadFromProblem({ date: "2026-11-28", time: "10:15" }, now)).toBeNull();
  });

  it("does not take a rolled-over date", () => {
    expect(customInstant({ date: "2026-04-31", time: "" })).toBeNull();
    expect(customInstant({ date: "2028-02-29", time: "12:00" })).toEqual(new Date(2028, 1, 29, 12, 0));
  });
});

describe("customFromInstant", () => {
  it("fills the inputs with a saved moment in local time, or leaves them empty", () => {
    expect(customFromInstant(new Date(2026, 10, 20, 9, 5).toISOString())).toEqual({ date: "2026-11-20", time: "09:05" });
    expect(customFromInstant(null)).toEqual({ date: "", time: "" });
    expect(customFromInstant("nope")).toEqual({ date: "", time: "" });
  });
});

describe("read-from options, exact lists", () => {
  const common = ["now", "today", "last-7-days", "last-30-days", "custom", "everything"];

  it("edit: Keep as it is, then the six moments", () => {
    expect(readFromOptions("edit")).toEqual(["keep", ...common]);
  });

  it("resume: Since it was paused only for a mailbox that read before its pause", () => {
    expect(readFromOptions("resume", { pausedAt: "2026-11-20T08:00:00Z", lastSyncAt: "2026-11-20T07:58:00Z" })).toEqual(["since-paused", "keep", ...common]);
    expect(readFromOptions("resume")).toEqual(["keep", ...common]);
    expect(readFromOptions("add")).not.toContain("keep");
    expect(readFromOptions("add")).not.toContain("since-paused");
  });
});

describe("the instant sent for each option, on a fixed clock", () => {
  it("Now, Today, Last 7 days, Last 30 days, From a date, Everything", () => {
    expect(readFromInstant("now", now)).toBe(new Date(2026, 10, 28, 10, 15, 30).toISOString());
    expect(readFromInstant("today", now)).toBe(new Date(2026, 10, 28, 0, 0, 0, 0).toISOString());
    expect(readFromInstant("last-7-days", now)).toBe(new Date(now.getTime() - 7 * DAY).toISOString());
    expect(readFromInstant("last-30-days", now)).toBe(new Date(now.getTime() - 30 * DAY).toISOString());
    expect(readFromInstant("custom", now, { custom: { date: "2026-11-01", time: "08:00" } })).toBe(new Date(2026, 10, 1, 8, 0).toISOString());
    expect(readFromInstant("everything", now)).toBeNull();
  });

  it("takes a typed moment equal to now, and refuses one a minute later", () => {
    const atMinute = new Date(2026, 10, 28, 10, 15, 0, 0);
    expect(readFromInstant("custom", atMinute, { custom: { date: "2026-11-28", time: "10:15" } })).toBe(atMinute.toISOString());
    expect(readFromInstant("custom", atMinute, { custom: { date: "2026-11-28", time: "10:16" } })).toBeUndefined();
  });
});

describe("resumeRequest for every option", () => {
  it("since paused asks the server, keep sends nothing, the rest send readFrom", () => {
    const last7 = new Date(now.getTime() - 7 * DAY).toISOString();
    const last30 = new Date(now.getTime() - 30 * DAY).toISOString();
    expect(resumeRequest("since-paused", now)).toEqual({ sincePaused: true });
    expect(resumeRequest("since-paused", now)).not.toHaveProperty("readFrom");
    expect(resumeRequest("keep", now)).toEqual({});
    expect(resumeRequest("today", now)).toEqual({ readFrom: new Date(2026, 10, 28).toISOString() });
    expect(resumeRequest("last-7-days", now)).toEqual({ readFrom: last7 });
    expect(resumeRequest("last-30-days", now)).toEqual({ readFrom: last30 });
    expect(resumeRequest("everything", now)).toEqual({ readFrom: null });
  });

  it("sends nothing for a typed moment that is not valid, instead of a bad instant", () => {
    expect(resumeRequest("custom", now, { custom: { date: "", time: "" } })).toEqual({});
    expect(resumeRequest("custom", now, { custom: { date: "2026-12-01", time: "" } })).toEqual({});
    expect(resumeRequest("custom", now)).toEqual({});
  });
});

describe("readFromHint", () => {
  it("says each moment as itself", () => {
    for (const option of ["now", "today", "last-7-days", "last-30-days", "since-paused", "everything"] as const) {
      expect(readFromHint(option, now)).toEqual({ key: option });
    }
  });

  it("names the typed date, or asks for one while it is missing, not a date or still to come", () => {
    expect(readFromHint("custom", now, { custom: { date: "2026-11-20", time: "09:30" } })).toEqual({ key: "from", when: new Date(2026, 10, 20, 9, 30).toISOString() });
    expect(readFromHint("custom", now, { custom: { date: "", time: "" } })).toEqual({ key: "fromMissing" });
    expect(readFromHint("custom", now, { custom: { date: "2026-02-31", time: "" } })).toEqual({ key: "fromMissing" });
    expect(readFromHint("custom", now, { custom: { date: "2026-12-01", time: "" } })).toEqual({ key: "fromMissing" });
  });

  it("says what Keep as it is keeps: the saved date, or everything when none is saved", () => {
    expect(readFromHint("keep", now, { saved: "2026-11-01T00:00:00.000Z" })).toEqual({ key: "from", when: "2026-11-01T00:00:00.000Z" });
    expect(readFromHint("keep", now, { saved: null })).toEqual({ key: "everything" });
    expect(readFromHint("keep", now)).toEqual({ key: "everything" });
  });
});

describe("readFromHintText", () => {
  const en = (k: TranslationKey) => translate(k, "en");
  const es = (k: TranslationKey) => translate(k, "es");
  const fmt = (iso: string) => `<${iso}>`;

  it("never contradicts Now or Everything", () => {
    expect(readFromHintText({ key: "now" }, en, fmt)).toBe("Only emails that arrive from now on become tickets. Older ones are ignored, even after a restart.");
    expect(readFromHintText({ key: "now" }, es, fmt)).toBe("Solo los correos que lleguen a partir de ahora se convierten en tickets. Los anteriores se ignoran, también tras un reinicio.");
    expect(readFromHintText({ key: "everything" }, en, fmt)).toBe("Every email in the folder becomes a ticket, old ones included.");
    expect(readFromHintText({ key: "everything" }, es, fmt)).toBe("Todos los correos de la carpeta se convierten en tickets, también los antiguos.");
  });

  it("says the moments back in time and a date", () => {
    expect(readFromHintText({ key: "today" }, en, fmt)).toBe("Emails from today at 00:00 on become tickets; older ones are ignored.");
    expect(readFromHintText({ key: "last-7-days" }, en, fmt)).toBe("Emails from the last 7 days, and new ones, become tickets; older ones are ignored.");
    expect(readFromHintText({ key: "last-30-days" }, es, fmt)).toBe("Los correos de los últimos 30 días y los nuevos se convierten en tickets; los anteriores se ignoran.");
    expect(readFromHintText({ key: "from", when: "2026-11-20T09:30:00.000Z" }, en, fmt)).toBe("Emails from <2026-11-20T09:30:00.000Z> on become tickets; older ones are ignored.");
    expect(readFromHintText({ key: "from", when: "2026-11-20T09:30:00.000Z" }, es, fmt)).toBe("Los correos desde el <2026-11-20T09:30:00.000Z> se convierten en tickets; los anteriores se ignoran.");
    expect(readFromHintText({ key: "fromMissing" }, en, fmt)).toBe("Emails from the date you choose on become tickets; older ones are ignored.");
    expect(readFromHintText({ key: "since-paused" }, en, fmt)).toBe("Emails that arrived since it was paused, and new ones, become tickets; older ones are ignored.");
  });

  it("asks from when to read on resuming, without saying older ones are skipped", () => {
    expect(translate("emailAddresses.resume.text", "en")).toBe("Choose which emails to read when it resumes.");
    expect(translate("emailAddresses.resume.text", "es")).toBe("Elige qué correos leer al reanudar.");
  });
});
