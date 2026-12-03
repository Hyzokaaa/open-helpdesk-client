import { useEffect, useMemo, useState } from "react";
import { listTicketStatuses, type TicketStatusDto } from "../services/ticket-status.service";

/*
 * The workspace's statuses, loaded once per workspace and shared by every screen that shows or
 * picks a status. The settings drop them when they change, and every screen loads them again.
 */
const loaded = new Map<string, Promise<TicketStatusDto[]>>();
const listeners = new Set<() => void>();

function load(slug: string): Promise<TicketStatusDto[]> {
  let statuses = loaded.get(slug);
  if (!statuses) {
    statuses = listTicketStatuses(slug).catch((error) => {
      // A failed load is tried again next time, not kept
      loaded.delete(slug);
      throw error;
    });
    loaded.set(slug, statuses);
  }
  return statuses;
}

/** Called when a workspace's statuses change: whoever shows them loads them again. */
export function invalidateTicketStatuses(slug: string): void {
  loaded.delete(slug);
  for (const listener of listeners) listener();
}

export interface WorkspaceTicketStatuses {
  /** By position; empty until loaded. */
  statuses: TicketStatusDto[];
  byId: Map<string, TicketStatusDto>;
  loaded: boolean;
}

export function useTicketStatuses(slug: string | undefined): WorkspaceTicketStatuses {
  const [statuses, setStatuses] = useState<TicketStatusDto[] | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);

  useEffect(() => {
    if (!slug) return;
    let current = true;
    load(slug)
      .then((list) => { if (current) setStatuses([...list].sort((a, b) => a.position - b.position)); })
      // Without them every status still shows, as its behaviour
      .catch(() => { if (current) setStatuses([]); });
    return () => { current = false; };
  }, [slug, version]);

  return useMemo(() => ({
    statuses: statuses ?? [],
    byId: new Map((statuses ?? []).map((s) => [s.id, s])),
    loaded: statuses !== null,
  }), [statuses]);
}
