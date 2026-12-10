import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { parsePageParam, readPageSize, savePageSize } from "@modules/app/domain/core/pagination";
import { ListSort, SortOrder, listParams, nextSort, parseSearchParam, parseSortParams } from "@modules/app/domain/core/list-query";
import useDebouncedValue from "./useDebouncedValue";

interface Options<F extends string> {
  /** Where this browser remembers the page size chosen for the list. */
  storageKey: string;
  /** The columns the server can sort by. */
  fields: readonly F[];
  defaultSort: ListSort<F>;
}

/**
 * A searchable, sorted, paged list whose state is in the address (see list-query.ts). The search
 * box shows what is typed at once; the list follows when typing pauses.
 */
export default function useListQuery<F extends string>({ storageKey, fields, defaultSort }: Options<F>) {
  const [params, setParams] = useSearchParams();
  const query = parseSearchParam(params.get("q"));
  const sort = parseSortParams(params.get("sort"), params.get("order"), fields, defaultSort);
  const page = parsePageParam(params.get("page"));
  const [limit, setLimitState] = useState(() => readPageSize(storageKey));
  const [search, setSearch] = useState(query);
  const settled = useDebouncedValue(search);
  const defaults = { sort: defaultSort };

  // Typing pauses: the list follows, from page 1, without a history entry per pause
  useEffect(() => {
    if (parseSearchParam(settled) === query) return;
    setParams((prev) => listParams(prev, { search: settled }, defaults), { replace: true });
  }, [settled]);

  // The address changed some other way (back button, a link): the box shows its search
  useEffect(() => {
    if (parseSearchParam(settled) !== query) setSearch(query);
  }, [query]);

  const setPage = useCallback(
    (next: number) => setParams((prev) => listParams(prev, { page: next }, defaults)),
    [setParams],
  );

  const sortBy = (field: F, firstOrder: SortOrder = "asc") =>
    setParams((prev) => listParams(prev, { sort: nextSort(sort, field, firstOrder) }, defaults));

  const setLimit = (next: number) => {
    savePageSize(storageKey, next);
    setLimitState(next);
    setParams((prev) => listParams(prev, {}, defaults));
  };

  return { search, setSearch, query, sort, sortBy, page, setPage, limit, setLimit };
}
