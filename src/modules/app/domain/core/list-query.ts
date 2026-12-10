/**
 * The state of a searchable, sorted, paged list as it lives in the address, so a reload, the back
 * button or a shared link shows the same list: `?q=` the search, `?sort=` and `?order=` the order,
 * `?page=` the page.
 */

export type SortOrder = "asc" | "desc";

export interface ListSort<F extends string = string> {
  by: F;
  order: SortOrder;
}

/** Longest search sent: the server refuses longer ones. */
export const MAX_SEARCH_LENGTH = 200;

/** The search from the address, trimmed and cut to the length the server takes. */
export function parseSearchParam(value: string | null): string {
  return (value ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
}

/** The order from the address, when it names a column that can be sorted; the default otherwise. */
export function parseSortParams<F extends string>(
  by: string | null,
  order: string | null,
  fields: readonly F[],
  fallback: ListSort<F>,
): ListSort<F> {
  if (!by || !(fields as readonly string[]).includes(by)) return fallback;
  return { by: by as F, order: order === "asc" || order === "desc" ? order : fallback.order };
}

/**
 * The order after clicking a column: the same column turns around, another starts from its natural
 * first direction (text A→Z, numbers and dates largest first).
 */
export function nextSort<F extends string>(current: ListSort<F>, field: F, firstOrder: SortOrder = "asc"): ListSort<F> {
  if (current.by === field) return { by: field, order: current.order === "asc" ? "desc" : "asc" };
  return { by: field, order: firstOrder };
}

/**
 * The address after a change: values equal to their default are left out, so the plain list has a
 * plain address. Any change but the page itself goes back to page 1.
 */
export function listParams<F extends string>(
  prev: URLSearchParams,
  change: { search?: string; sort?: ListSort<F>; page?: number },
  defaults: { sort: ListSort<F> },
): URLSearchParams {
  const next = new URLSearchParams(prev);
  const set = (key: string, value: string | null) => (value === null ? next.delete(key) : next.set(key, value));

  if (change.search !== undefined) set("q", parseSearchParam(change.search) || null);
  if (change.sort !== undefined) {
    const isDefault = change.sort.by === defaults.sort.by && change.sort.order === defaults.sort.order;
    set("sort", isDefault ? null : change.sort.by);
    set("order", isDefault ? null : change.sort.order);
  }
  const page = change.page ?? 1;
  set("page", page > 1 ? String(page) : null);
  return next;
}
