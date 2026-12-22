import { useEffect, useState } from "react";
import useDebouncedValue from "@modules/app/hooks/useDebouncedValue";
import { listWorkspaceDirectory } from "@modules/admin/services/admin.service";
import type { Workspace } from "../services/workspace.service";

/**
 * The installation's workspaces a system administrator is not a member of: they can open any of
 * them, but their own list (GET /workspaces) only holds their own. Searched by name, address or
 * domain and paged newest first; the dashboard and the sidebar's switcher both show them.
 */
export default function useOtherWorkspaces(enabled: boolean, pageSize: number) {
  const [search, setSearch] = useState("");
  const query = useDebouncedValue(search.trim());
  // The page belongs to the search it was asked for: a new search starts again at the first
  const [paging, setPaging] = useState({ query: "", page: 1 });
  const page = paging.query === query ? paging.page : 1;
  const [items, setItems] = useState<Workspace[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    setLoading(true);
    listWorkspaceDirectory({ q: query || undefined, membership: "others", sort: "createdAt", order: "desc", page, limit: pageSize })
      .then((result) => {
        if (!current) return;
        setItems((before) => (page === 1 ? result.items : [...before, ...result.items]));
        setTotal(result.total);
      })
      .catch(() => {
        if (current && page === 1) { setItems([]); setTotal(0); }
      })
      .finally(() => {
        if (current) { setLoading(false); setLoaded(true); }
      });
    return () => { current = false; };
  }, [enabled, query, page, pageSize]);

  return {
    search,
    setSearch,
    /** The search the items answer, once typing paused */
    query,
    items,
    total,
    loading,
    /** Asked at least once: until then, nothing to say about there being none */
    loaded,
    hasMore: items.length < total,
    loadMore: () => setPaging({ query, page: page + 1 }),
  };
}
