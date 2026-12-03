import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  listAllTickets,
  changeTicketStatus,
  pickupTicket,
  getTicket,
  type TicketListItem,
  type TicketFilters,
} from "../services/ticket.service";
import type { TicketStatusDto } from "@modules/ticket-status/services/ticket-status.service";
import { boardStatusesOf, groupIntoColumns } from "../domain/board-columns";
import useTranslation from "@modules/app/i18n/useTranslation";

/** The board's cards, by the workspace status of their column. */
export type BoardColumns = Record<string, TicketListItem[]>;

const POLL_INTERVAL = 30_000;

function storageKey(workspaceSlug: string): string {
  return `board-order:${workspaceSlug}`;
}

/** The order the cards were left in, by status column; an order saved by behaviour (before) no longer matches any. */
function loadOrder(workspaceSlug: string): Record<string, string[]> | null {
  try {
    const raw = localStorage.getItem(storageKey(workspaceSlug));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveOrder(workspaceSlug: string, columns: BoardColumns): void {
  const order: Record<string, string[]> = {};
  for (const [statusId, tickets] of Object.entries(columns)) {
    order[statusId] = tickets.map((t) => t.id);
  }
  try {
    localStorage.setItem(storageKey(workspaceSlug), JSON.stringify(order));
  } catch {
    // Without storage the board keeps its order until it reloads
  }
}

function applyOrder(tickets: TicketListItem[], savedIds: string[] | undefined): TicketListItem[] {
  if (!savedIds || savedIds.length === 0) {
    return tickets.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  }

  const known: TicketListItem[] = [];
  const newTickets: TicketListItem[] = [];

  for (const t of tickets) {
    if (savedIds.includes(t.id)) {
      known.push(t);
    } else {
      newTickets.push(t);
    }
  }

  known.sort((a, b) => savedIds.indexOf(a.id) - savedIds.indexOf(b.id));
  newTickets.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  return [...newTickets, ...known];
}

function arrange(tickets: TicketListItem[], columns: TicketStatusDto[], workspaceSlug: string): BoardColumns {
  const grouped = groupIntoColumns(tickets, columns);
  const saved = loadOrder(workspaceSlug);
  for (const statusId of Object.keys(grouped)) {
    grouped[statusId] = applyOrder(grouped[statusId], saved?.[statusId]);
  }
  return grouped;
}

export function useBoardTickets(
  workspaceSlug: string | undefined,
  filters: Omit<TicketFilters, "page" | "limit" | "excludeStatus">,
  /** The workspace's statuses: one column each (see boardStatusesOf). */
  statuses: TicketStatusDto[],
) {
  const { t } = useTranslation();
  const [columns, setColumns] = useState<BoardColumns>({});
  const [boardStatuses, setBoardStatuses] = useState<TicketStatusDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [truncatedInfo, setTruncatedInfo] = useState<{ truncated: boolean; total: number }>({ truncated: false, total: 0 });
  const isDragging = useRef(false);
  const fetched = useRef<TicketListItem[] | null>(null);
  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;
  // Every filter, so a change of project or category also reloads the board
  const filtersKey = JSON.stringify(filters);

  const layOut = useCallback((tickets: TicketListItem[]) => {
    if (!workspaceSlug) return;
    const shown = boardStatusesOf(statusesRef.current, tickets);
    setBoardStatuses(shown);
    setColumns(arrange(tickets, shown, workspaceSlug));
  }, [workspaceSlug]);

  const fetchData = useCallback(async (silent = false) => {
    if (!workspaceSlug) return;
    if (isDragging.current) return;
    if (!silent) setLoading(true);
    try {
      const { items, total, truncated } = await listAllTickets(workspaceSlug, {
        ...filters,
        excludeStatus: "discarded",
      });
      fetched.current = items;
      layOut(items);
      setTruncatedInfo({ truncated, total });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [workspaceSlug, filtersKey, layOut]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // The statuses may arrive after the tickets, or change in the settings
  useEffect(() => {
    if (fetched.current && !isDragging.current) layOut(fetched.current);
  }, [statuses, layOut]);

  useEffect(() => {
    const interval = setInterval(() => fetchData(true), POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchData]);

  const reorderColumn = useCallback((statusId: string, fromIndex: number, toIndex: number) => {
    if (!workspaceSlug) return;
    setColumns((prev) => {
      const items = [...(prev[statusId] ?? [])];
      const [moved] = items.splice(fromIndex, 1);
      items.splice(toIndex, 0, moved);
      const updated = { ...prev, [statusId]: items };
      saveOrder(workspaceSlug, updated);
      return updated;
    });
  }, [workspaceSlug]);

  const commitMove = useCallback(async (
    ticketId: string,
    fromStatusId: string,
    toStatusId: string,
    currentColumns: BoardColumns,
  ) => {
    if (!workspaceSlug) return;

    isDragging.current = true;
    const snapshot = structuredClone(currentColumns);
    saveOrder(workspaceSlug, currentColumns);
    const behaviourOf = (id: string) => statusesRef.current.find((s) => s.id === id)?.behaviour;

    try {
      // Out of the queue is a pickup: whoever moves it takes it
      if (behaviourOf(fromStatusId) === "open" && behaviourOf(toStatusId) !== "open") {
        await pickupTicket(workspaceSlug, ticketId, { statusId: toStatusId });
      } else {
        await changeTicketStatus(workspaceSlug, ticketId, { statusId: toStatusId });
      }
      isDragging.current = false;
      // Refetch only the moved ticket to get updated fields (assignee, etc.)
      getTicket(workspaceSlug, ticketId).then((detail) => {
        setColumns((prev) => {
          const col = prev[toStatusId];
          if (!col) return prev;
          return {
            ...prev,
            [toStatusId]: col.map((t) =>
              t.id === ticketId ? { ...t, status: detail.status, statusId: detail.statusId, assigneeId: detail.assigneeId } : t,
            ),
          };
        });
      }).catch(() => {});
    } catch {
      setColumns(snapshot);
      saveOrder(workspaceSlug, snapshot);
      toast.error(t("tickets.changeStatusError"));
      isDragging.current = false;
    }
  }, [workspaceSlug, t]);

  const setDragging = useCallback((value: boolean) => {
    isDragging.current = value;
  }, []);

  return { columns, boardStatuses, loading, truncatedInfo, commitMove, reorderColumn, setColumns, setDragging, refetch: () => fetchData() };
}
