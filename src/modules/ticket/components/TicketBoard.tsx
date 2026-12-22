import { isDirectAssignee } from "../domain/ticket-assignees";
import { canMoveTicketStatus } from "../domain/can-move-ticket-status";
import { useState, useCallback, useRef, useEffect } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useTranslation from "@modules/app/i18n/useTranslation";
import { useBoardTickets, type BoardColumns } from "../hooks/useBoardTickets";
import TicketColumn from "./TicketColumn";
import TicketCard from "./TicketCard";
import { MAX_BOARD_TICKETS, type TicketListItem, type TicketFilters } from "../services/ticket.service";
import { canDropOn } from "../domain/board-columns";
import { useTicketStatuses } from "@modules/ticket-status/hooks/useTicketStatuses";
import { statusColorHex, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import type { Tag } from "@modules/tag/services/tag.service";
import type { TicketCategoryDto } from "@modules/project/services/project.service";

interface Props {
  workspaceSlug: string;
  filters: Omit<TicketFilters, "page" | "limit" | "excludeStatus">;
  tags: Tag[];
  categories: TicketCategoryDto[];
  onTicketClick: (ticketId: string) => void;
  canChangeStatus: boolean;
  canMoveToOpen?: boolean;
  canViewAll?: boolean;
  /** The teams the viewer is in: tickets assigned to them are theirs to move. */
  myTeamIds?: string[];
  userId?: string;
  refreshTrigger?: number;
  /** A card dropped out of Resolved asks to reopen it, with a reason; without it the card goes back. droppedOn is the status of the column. */
  onReopenRequest?: (ticketId: string, droppedOn: string) => void;
}

const EMPTY_TEAMS: string[] = [];

export default function TicketBoard({ workspaceSlug, filters, tags, categories, onTicketClick, canChangeStatus, canMoveToOpen, canViewAll, myTeamIds = EMPTY_TEAMS, userId, refreshTrigger, onReopenRequest }: Props) {
  const { t, tEnum, lang } = useTranslation();
  const ticketStatuses = useTicketStatuses(workspaceSlug);
  const { columns, boardStatuses, loading, truncatedInfo, commitMove, reorderColumn, setColumns, setDragging, refetch } = useBoardTickets(workspaceSlug, filters, ticketStatuses.statuses);
  const statusById = useCallback((id: string | null) => (id ? boardStatuses.find((s) => s.id === id) : undefined), [boardStatuses]);
  const [activeTicket, setActiveTicket] = useState<TicketListItem | null>(null);
  const [activeWidth, setActiveWidth] = useState(0);
  const [draggingFromStatus, setDraggingFromStatus] = useState<string | null>(null);
  const dragStartColumns = useRef<BoardColumns | null>(null);
  const dragStartStatus = useRef<string | null>(null);
  const initialTrigger = useRef(refreshTrigger);

  useEffect(() => {
    if (refreshTrigger !== undefined && refreshTrigger !== initialTrigger.current) {
      refetch();
      initialTrigger.current = refreshTrigger;
    }
  }, [refreshTrigger]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  const columnsRef = useRef(columns);
  columnsRef.current = columns;

  /** The column (a status id) of a card, or the column itself. */
  const findColumn = useCallback((id: string): string | null => {
    if (id in columnsRef.current) return id;
    for (const [statusId, tickets] of Object.entries(columnsRef.current)) {
      if (tickets.some((t) => t.id === id)) return statusId;
    }
    return null;
  }, []);

  const isTicketReadonly = useCallback((ticket: TicketListItem) => {
    if (canViewAll) return false;
    // Agents move their own tickets, or open ones, which dragging picks up
    // Who asked for it has it as work only when assigned by name, not through their team
    const asker = ticket.reporterId === userId && !isDirectAssignee(ticket, userId);
    return (asker || !canMoveTicketStatus(ticket, userId, () => false, myTeamIds)) && ticket.status !== 'open';
  }, [canViewAll, userId, myTeamIds]);

  const handleDragStart = (event: DragStartEvent) => {
    const id = event.active.id as string;
    const status = findColumn(id);
    if (status && !(id in columns)) {
      setActiveTicket(columns[status].find((t) => t.id === id) ?? null);
      dragStartColumns.current = structuredClone(columns);
      dragStartStatus.current = status;
      setDraggingFromStatus(status);
      setDragging(true);
      const el = document.querySelector(`[data-ticket-id="${id}"]`);
      if (el) setActiveWidth(el.getBoundingClientRect().width);
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;
    if (activeId === overId) return;

    const fromCol = findColumn(activeId);
    const toCol = findColumn(overId);
    if (!fromCol || !toCol || fromCol === toCol) return;

    const target = statusById(toCol);
    if (!canDropOn(target, statusById(dragStartStatus.current)?.behaviour ?? null, !!canMoveToOpen) && toCol !== dragStartStatus.current) {
      if (dragStartColumns.current) {
        setColumns(dragStartColumns.current);
      }
      return;
    }

    setColumns((prev) => {
      const ticket = prev[fromCol].find((t) => t.id === activeId);
      if (!ticket || !target) return prev;

      const fromItems = prev[fromCol].filter((t) => t.id !== activeId);
      const toItems = prev[toCol].filter((t) => t.id !== activeId);
      const moved = { ...ticket, statusId: toCol, status: target.behaviour };

      const overIndex = toItems.findIndex((t) => t.id === overId);
      if (overIndex >= 0) {
        toItems.splice(overIndex, 0, moved);
      } else {
        toItems.push(moved);
      }

      return { ...prev, [fromCol]: fromItems, [toCol]: toItems };
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTicket(null);
    setDragging(false);
    setDraggingFromStatus(null);

    if (!over || !dragStartColumns.current || !dragStartStatus.current) {
      dragStartColumns.current = null;
      dragStartStatus.current = null;
      return;
    }

    const ticketId = active.id as string;
    const originalStatus = dragStartStatus.current;
    const currentCol = findColumn(ticketId);
    const startColumns = dragStartColumns.current;

    dragStartColumns.current = null;
    dragStartStatus.current = null;

    if (!currentCol) return;

    // Intra-column reorder (same column, or already moved to new column by onDragOver)
    const items = columnsRef.current[currentCol];
    const fromIndex = items.findIndex((t) => t.id === ticketId);
    const overId = over.id as string;
    const toIndex = items.findIndex((t) => t.id === overId);

    if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
      reorderColumn(currentCol, fromIndex, toIndex);
    }

    // Out of Resolved to work is reopening: the card goes back while the reason is asked; once
    // reopened, the board reloads. Between two resolved statuses it is a plain change
    const fromBehaviour = statusById(originalStatus)?.behaviour;
    if (currentCol !== originalStatus && fromBehaviour === "resolved" && statusById(currentCol)?.behaviour !== "resolved") {
      setColumns(startColumns);
      onReopenRequest?.(ticketId, currentCol);
      return;
    }

    // Cross-column: commit status change to backend
    if (currentCol !== originalStatus) {
      if (!canChangeStatus) {
        setColumns(structuredClone(columnsRef.current));
        return;
      }
      commitMove(ticketId, originalStatus, currentCol, columnsRef.current);
    }
  };

  const handleDragCancel = () => {
    setActiveTicket(null);
    setDragging(false);
    setDraggingFromStatus(null);
    if (dragStartColumns.current) {
      setColumns(dragStartColumns.current);
      dragStartColumns.current = null;
      dragStartStatus.current = null;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner width={24} />
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      {truncatedInfo.truncated && (
        <div className="mb-3 px-3 py-2 text-sm rounded bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-300 dark:border-yellow-700 text-yellow-700 dark:text-yellow-300">
          {t("tickets.boardTruncated").replace("{shown}", String(MAX_BOARD_TICKETS)).replace("{total}", String(truncatedInfo.total))}
        </div>
      )}
      <div className="flex gap-4 overflow-x-auto pb-4 h-full">
        {boardStatuses.map((status) => (
          <TicketColumn
            key={status.id}
            status={status.id}
            label={ticketStatusLabel(status, t as (key: string) => string, lang)}
            color={statusColorHex(status.color)}
            inactive={!status.isActive}
            tickets={columns[status.id] ?? []}
            tags={tags}
            categories={categories}
            onTicketClick={onTicketClick}
            tEnum={tEnum}
            blocked={draggingFromStatus !== null && draggingFromStatus !== status.id
              && !canDropOn(status, statusById(draggingFromStatus)?.behaviour ?? null, !!canMoveToOpen)}
            isTicketDisabled={isTicketReadonly}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTicket && (
          <div style={{ width: activeWidth || undefined }}>
            <TicketCard
              ticket={activeTicket}
              tags={tags}
              categoryName={categories.find((c) => c.id === activeTicket.categoryId)?.name}
              onClick={() => {}}
              tEnum={tEnum}
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
