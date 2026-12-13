import { describe, expect, it } from "vitest";
import { matchesMemberSearch, nextSort, sortOrganizationMembers, sortOrganizations } from "./organization-sort";
import type { Organization, OrganizationMember } from "../services/organization.service";

const org = (name: string, memberCount: number, open: number, total: number): Organization => ({
  id: name, name, description: null, notes: null, domains: [], reference: null, logo: null, memberCount, tickets: { open, total },
});
const list = [org("beta", 2, 5, 9), org("Álvaro Ltd", 7, 0, 3), org("acme", 2, 1, 12)];
const names = (orgs: Organization[]) => orgs.map((o) => o.name);

describe("sortOrganizations", () => {
  it("sorts names as people read them, up and down", () => {
    expect(names(sortOrganizations(list, "name", "ASC"))).toEqual(["acme", "Álvaro Ltd", "beta"]);
    expect(names(sortOrganizations(list, "name", "DESC"))).toEqual(["beta", "Álvaro Ltd", "acme"]);
  });

  it("sorts counts as numbers, with ties in name order", () => {
    expect(names(sortOrganizations(list, "totalTickets", "DESC"))).toEqual(["acme", "beta", "Álvaro Ltd"]);
    expect(names(sortOrganizations(list, "members", "ASC"))).toEqual(["acme", "beta", "Álvaro Ltd"]);
    expect(names(sortOrganizations(list, "openTickets", "ASC"))).toEqual(["Álvaro Ltd", "acme", "beta"]);
  });

  it("keeps the list as it came with no column chosen, without changing it", () => {
    expect(sortOrganizations(list, null, "ASC")).toBe(list);
    sortOrganizations(list, "name", "ASC");
    expect(names(list)).toEqual(["beta", "Álvaro Ltd", "acme"]);
  });
});

describe("nextSort", () => {
  it("sorts a new column up and flips the same one", () => {
    expect(nextSort({ key: null, order: "ASC" }, "name")).toEqual({ key: "name", order: "ASC" });
    expect(nextSort({ key: "name", order: "ASC" }, "name")).toEqual({ key: "name", order: "DESC" });
    expect(nextSort({ key: "name", order: "DESC" }, "members")).toEqual({ key: "members", order: "ASC" });
  });
});

const person = (firstName: string, email: string, role = "user"): OrganizationMember => ({ userId: firstName, firstName, lastName: "", email, avatarUrl: null, role });

describe("sortOrganizationMembers", () => {
  const people = [person("Óscar", "z@x.com"), person("ana", "b@x.com", "agent"), person("Bea", "a@x.com")];

  it("lists by name when unsorted, case and accents aside", () => {
    expect(sortOrganizationMembers(people, null, "ASC").map((m) => m.firstName)).toEqual(["ana", "Bea", "Óscar"]);
  });

  it("sorts by email or role both ways, ties by name", () => {
    expect(sortOrganizationMembers(people, "email", "DESC").map((m) => m.firstName)).toEqual(["Óscar", "ana", "Bea"]);
    expect(sortOrganizationMembers(people, "role", "ASC").map((m) => m.firstName)).toEqual(["ana", "Bea", "Óscar"]);
  });
});

describe("matchesMemberSearch", () => {
  it("finds a person by name or email, ignoring case and spaces around", () => {
    expect(matchesMemberSearch(person("Bea", "bea@acme.com"), "  BEA ")).toBe(true);
    expect(matchesMemberSearch(person("Bea", "bea@acme.com"), "acme")).toBe(true);
    expect(matchesMemberSearch(person("Bea", "bea@acme.com"), "ana")).toBe(false);
    expect(matchesMemberSearch(person("Bea", "bea@acme.com"), "")).toBe(true);
  });
});
