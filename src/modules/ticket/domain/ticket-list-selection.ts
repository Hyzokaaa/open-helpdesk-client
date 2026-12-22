import { PRIORITIES, STATUSES } from "./ticket-enums";

/** In the department, organization and category filters, the tickets that have none. */
export const FILTER_NONE = "none";
/** In the department filter, the departments the viewer is an agent of, whichever they are at the time. */
export const FILTER_MINE = "mine";

/** What an agent sees by default: the tickets still to work on (the behaviours, whatever their statuses). */
export const ACTIVE_STATUSES: string[] = ["open", "pending", "in-progress", "waiting"];

/** A workspace status, as the filters need it. */
export interface StatusOption {
  id: string;
  behaviour: string;
}

/**
 * The filters chosen in the popover. Within a filter any value matches; an empty list does not
 * filter. `statusIds` (workspace statuses) is null while nothing was chosen, which means the
 * default for the role: by behaviour, so statuses added later are in it too.
 */
export interface TicketListSelection {
  statusIds: string[] | null;
  priorities: string[];
  departmentIds: string[];
  /** Tickets assigned to any of these teams; "mine" adds the viewer's. */
  teamIds: string[];
  /** Who has it: "mine" (the viewer, directly or through a team) and/or "none" (the queue). */
  assigned: string[];
  organizationIds: string[];
  categoryIds: string[];
  tagIds: string[];
  /** Only the tickets reopened at least once. */
  reopened: boolean;
}

export const EMPTY_SELECTION: TicketListSelection = {
  statusIds: null, priorities: [], departmentIds: [], teamIds: [], assigned: [], organizationIds: [], categoryIds: [], tagIds: [], reopened: false,
};

/** Requesters see their whole history by default; the team, its queue. */
export function defaultBehaviours(isReporter: boolean): string[] {
  return isReporter ? [...STATUSES] : ACTIVE_STATUSES;
}

/** The workspace statuses of the default for the role. */
function defaultStatusIds(all: StatusOption[], isReporter: boolean): string[] {
  const behaviours = defaultBehaviours(isReporter);
  return all.filter((s) => behaviours.includes(s.behaviour)).map((s) => s.id);
}

/** The statuses ticked, in the order of `all` (the workspace's statuses as the filter lists them). */
export function shownStatusIds(selection: TicketListSelection, all: StatusOption[], isReporter: boolean): string[] {
  const chosen = selection.statusIds ?? defaultStatusIds(all, isReporter);
  return all.filter((s) => chosen.includes(s.id)).map((s) => s.id);
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((v) => b.includes(v));

/** The statuses after ticking or unticking one; the last one ticked stays, so the list is never empty by mistake. */
export function toggleStatus(selection: TicketListSelection, statusId: string, all: StatusOption[], isReporter: boolean): string[] | null {
  const shown = shownStatusIds(selection, all, isReporter);
  if (shown.length === 1 && shown[0] === statusId) return selection.statusIds;
  const next = shown.includes(statusId) ? shown.filter((s) => s !== statusId) : [...shown, statusId];
  return normalizeStatuses(next, all, isReporter);
}

/** "All" ticks every status; ticked again, it goes back to the default. */
export function toggleAllStatuses(selection: TicketListSelection, all: StatusOption[], isReporter: boolean): string[] | null {
  const every = shownStatusIds(selection, all, isReporter).length === all.length;
  return every ? null : normalizeStatuses(all.map((s) => s.id), all, isReporter);
}

/** The default is kept as null, so a later change of role, of the default or of the statuses still applies. */
function normalizeStatuses(statusIds: string[], all: StatusOption[], isReporter: boolean): string[] | null {
  return sameSet(statusIds, defaultStatusIds(all, isReporter)) ? null : all.filter((s) => statusIds.includes(s.id)).map((s) => s.id);
}

export function isDefaultStatuses(selection: TicketListSelection): boolean {
  return selection.statusIds === null;
}

/**
 * What to ask the API for. The default goes by behaviour, so it needs no list of statuses and
 * takes new ones; a choice goes by status; every status ticked asks for none.
 */
export function statusParams(selection: TicketListSelection, all: StatusOption[], isReporter: boolean): { statuses?: string[]; statusIds?: string[] } {
  if (selection.statusIds === null) return isReporter ? {} : { statuses: defaultBehaviours(isReporter) };
  // Until the statuses load, the choice is asked for as it was saved
  if (all.length === 0) return { statusIds: selection.statusIds };
  const shown = shownStatusIds(selection, all, isReporter);
  return shown.length === all.length ? {} : { statusIds: shown };
}

/** Adds the value, or takes it away when it is there. */
export function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** How many filters narrow the list: a filter counts once, however many values it has. */
export function selectionFilterCount(selection: TicketListSelection, isReporter: boolean): number {
  return (isDefaultStatuses(selection) ? 0 : 1)
    + [selection.priorities, selection.departmentIds, selection.teamIds, selection.assigned, selection.organizationIds, selection.categoryIds, selection.tagIds]
      .filter((list) => list.length > 0).length
    + (selection.reopened ? 1 : 0);
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && v.length > 0))] : [];

/** A remembered selection, keeping only what can still be a value; anything else is the default. */
export function parseSelection(raw: string | null): TicketListSelection {
  if (!raw) return EMPTY_SELECTION;
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return EMPTY_SELECTION;
    data = parsed;
  } catch {
    return EMPTY_SELECTION;
  }
  // A selection saved by behaviour (before the workspace statuses) is not one any more: the default
  const statusIds = strings(data.statusIds);
  return {
    statusIds: statusIds.length ? statusIds : null,
    priorities: strings(data.priorities).filter((p) => (PRIORITIES as readonly string[]).includes(p)),
    departmentIds: strings(data.departmentIds),
    teamIds: strings(data.teamIds),
    assigned: strings(data.assigned).filter((v) => v === FILTER_MINE || v === FILTER_NONE),
    organizationIds: strings(data.organizationIds),
    categoryIds: strings(data.categoryIds),
    tagIds: strings(data.tagIds).filter((id) => id !== FILTER_NONE),
    reopened: data.reopened === true,
  };
}

/** The ids the workspace has today, per filter; a filter left out is not checked. */
export interface KnownIds {
  statusIds?: string[];
  departmentIds?: string[];
  teamIds?: string[];
  organizationIds?: string[];
  categoryIds?: string[];
  tagIds?: string[];
}

/** Drops the departments, organizations, categories and tags that no longer exist. */
export function pruneSelection(selection: TicketListSelection, known: KnownIds): TicketListSelection {
  const keep = (list: string[], ids?: string[], specials = [FILTER_NONE]) =>
    ids ? list.filter((id) => specials.includes(id) || ids.includes(id)) : list;
  const statusIds = selection.statusIds && known.statusIds
    ? selection.statusIds.filter((id) => known.statusIds!.includes(id))
    : selection.statusIds;
  const next = {
    ...selection,
    // Every status chosen gone: back to the default rather than an empty list
    statusIds: statusIds && statusIds.length ? statusIds : null,
    departmentIds: keep(selection.departmentIds, known.departmentIds, [FILTER_NONE, FILTER_MINE]),
    teamIds: keep(selection.teamIds, known.teamIds, [FILTER_MINE]),
    organizationIds: keep(selection.organizationIds, known.organizationIds),
    categoryIds: keep(selection.categoryIds, known.categoryIds),
    tagIds: keep(selection.tagIds, known.tagIds, []),
  };
  const changed = next.statusIds?.length !== selection.statusIds?.length
    || (["departmentIds", "teamIds", "organizationIds", "categoryIds", "tagIds"] as const).some((k) => next[k].length !== selection[k].length);
  return changed ? next : selection;
}

const storageKey = (workspaceSlug: string) => `ticket_filters:${workspaceSlug}`;

/** The selection this browser remembers for a workspace, or the default when storage is empty or blocked. */
export function readSelection(workspaceSlug: string | undefined): TicketListSelection {
  if (!workspaceSlug) return EMPTY_SELECTION;
  try {
    return parseSelection(window.localStorage.getItem(storageKey(workspaceSlug)));
  } catch {
    return EMPTY_SELECTION;
  }
}

export function saveSelection(workspaceSlug: string | undefined, selection: TicketListSelection): void {
  if (!workspaceSlug) return;
  try {
    window.localStorage.setItem(storageKey(workspaceSlug), JSON.stringify(selection));
  } catch {
    // Blocked storage: the selection lasts until the page is left
  }
}
