import type { Organization, OrganizationMember } from "../services/organization.service";

export type OrganizationSortKey = "name" | "members" | "openTickets" | "totalTickets";
export type SortOrder = "ASC" | "DESC";

const VALUE: Record<OrganizationSortKey, (org: Organization) => string | number> = {
  name: (org) => org.name,
  members: (org) => org.memberCount ?? 0,
  openTickets: (org) => org.tickets?.open ?? 0,
  totalTickets: (org) => org.tickets?.total ?? 0,
};

/**
 * The organizations sorted by a column, as a new list. Names compare the way people read them
 * (case and accents aside); ties keep the name order, so the list never jumps around.
 */
export function sortOrganizations(organizations: Organization[], key: OrganizationSortKey | null, order: SortOrder): Organization[] {
  if (!key) return organizations;
  const byName = (a: Organization, b: Organization) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
  const sign = order === "ASC" ? 1 : -1;
  return [...organizations].sort((a, b) => {
    const va = VALUE[key](a), vb = VALUE[key](b);
    const diff = typeof va === "number" && typeof vb === "number" ? va - vb : byName(a, b);
    return diff !== 0 ? sign * diff : byName(a, b);
  });
}

/** Clicking a column: the first time sorts it up, again flips it, as in the ticket list. */
export function nextSort<K extends string>(current: { key: K | null; order: SortOrder }, key: K): { key: K; order: SortOrder } {
  return current.key === key ? { key, order: current.order === "ASC" ? "DESC" : "ASC" } : { key, order: "ASC" };
}

export type OrganizationMemberSortKey = "name" | "email" | "role";

const fullName = (m: OrganizationMember) => `${m.firstName} ${m.lastName}`.trim();
const MEMBER_VALUE: Record<OrganizationMemberSortKey, (m: OrganizationMember) => string> = {
  name: fullName,
  email: (m) => m.email,
  role: (m) => m.role,
};

/** An organization's people sorted by a column, as a new list; ties keep the name order. Unsorted: by name. */
export function sortOrganizationMembers(members: OrganizationMember[], key: OrganizationMemberSortKey | null, order: SortOrder): OrganizationMember[] {
  const compare = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
  const sign = key && order === "DESC" ? -1 : 1;
  return [...members].sort((a, b) => {
    const diff = key ? compare(MEMBER_VALUE[key](a), MEMBER_VALUE[key](b)) : 0;
    return diff !== 0 ? sign * diff : compare(fullName(a), fullName(b));
  });
}

/** Whether a person matches what was typed in the members search: by name or email. */
export function matchesMemberSearch(member: OrganizationMember, search: string): boolean {
  const query = search.trim().toLowerCase();
  if (!query) return true;
  return fullName(member).toLowerCase().includes(query) || member.email.toLowerCase().includes(query);
}
