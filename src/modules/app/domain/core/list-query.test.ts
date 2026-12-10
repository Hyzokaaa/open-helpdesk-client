import { describe, expect, it } from "vitest";
import { listParams, nextSort, parseSearchParam, parseSortParams } from "./list-query";

const FIELDS = ["name", "total"] as const;
const DEFAULT = { by: "name", order: "asc" } as const;

describe("parseSearchParam", () => {
  it("trims and cuts to what the server takes", () => {
    expect(parseSearchParam("  acme ")).toBe("acme");
    expect(parseSearchParam(null)).toBe("");
    expect(parseSearchParam("x".repeat(300))).toHaveLength(200);
  });
});

describe("parseSortParams", () => {
  it("keeps a column that can be sorted, with its direction", () => {
    expect(parseSortParams("total", "desc", FIELDS, DEFAULT)).toEqual({ by: "total", order: "desc" });
  });

  it("falls back for an unknown column or direction", () => {
    expect(parseSortParams("password", "asc", FIELDS, DEFAULT)).toEqual(DEFAULT);
    expect(parseSortParams("total", "sideways", FIELDS, DEFAULT)).toEqual({ by: "total", order: "asc" });
    expect(parseSortParams(null, null, FIELDS, DEFAULT)).toEqual(DEFAULT);
  });
});

describe("nextSort", () => {
  it("turns the same column around and starts another in its first direction", () => {
    expect(nextSort({ by: "name", order: "asc" }, "name")).toEqual({ by: "name", order: "desc" });
    expect(nextSort({ by: "name", order: "asc" }, "total", "desc")).toEqual({ by: "total", order: "desc" });
  });
});

describe("listParams", () => {
  const defaults = { sort: DEFAULT };

  it("writes the search and goes back to page 1, keeping other parameters", () => {
    const next = listParams(new URLSearchParams("page=3&month=2026-12"), { search: " acme " }, defaults);
    expect(next.toString()).toBe("month=2026-12&q=acme");
  });

  it("leaves defaults out of the address", () => {
    const next = listParams(new URLSearchParams("q=x&sort=total&order=desc"), { search: "", sort: DEFAULT }, defaults);
    expect(next.toString()).toBe("");
  });

  it("writes a page past the first", () => {
    expect(listParams(new URLSearchParams("q=x"), { page: 2 }, defaults).toString()).toBe("q=x&page=2");
  });
});
