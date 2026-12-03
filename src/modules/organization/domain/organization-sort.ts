import type { Organization } from "../services/organization.service";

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
export function nextSort(current: { key: OrganizationSortKey | null; order: SortOrder }, key: OrganizationSortKey): { key: OrganizationSortKey; order: SortOrder } {
  return current.key === key ? { key, order: current.order === "ASC" ? "DESC" : "ASC" } : { key, order: "ASC" };
}
