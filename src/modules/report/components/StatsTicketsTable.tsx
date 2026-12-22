import { lazy, ReactNode, Suspense, useEffect, useState } from "react";
import clsx from "clsx";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import PageLoader from "@modules/shared/components/PageLoader/PageLoader";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { listTickets, type TicketFilters, type TicketListItem } from "@modules/ticket/services/ticket.service";
import TicketStatusBadge from "@modules/ticket-status/components/TicketStatusBadge";
import { useTicketStatuses } from "@modules/ticket-status/hooks/useTicketStatuses";
import { filterableStatuses, statusOf, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";

// Opened in a sheet over the stats, as from the ticket list
const TicketDetailPage = lazy(() => import("@modules/ticket/pages/TicketDetailPage"));

/** The tickets table: every column sorts by its own key. */
const TICKET_COLUMNS: TableColumn[] = [
  { key: "ticketNumber", labelKey: "tickets.col.number" },
  { key: "name", labelKey: "tickets.col.name", hideable: false },
  { key: "status", labelKey: "tickets.col.status" },
  { key: "priority", labelKey: "tickets.col.priority" },
  { key: "createdAt", labelKey: "tickets.col.created" },
];

interface Props {
  workspaceSlug: string;
  /** Which tickets it lists (assigned to someone, to a team, asked for by someone…). */
  filter: Partial<TicketFilters>;
  /** Its heading; the count is added after it. */
  title: string;
  /** More choices beside the status filter (which tickets of the person…). */
  controls?: ReactNode;
}

/**
 * The tickets under a statistics page (an agent's, a team's): sortable, filtered by status and
 * paginated; one opens in a sheet over the page, and changing it there reloads the table.
 */
export default function StatsTicketsTable({ workspaceSlug, filter, title, controls }: Props) {
  const { t, tEnum, lang } = useTranslation();
  const formatDate = useFormatDate();
  const ticketStatuses = useTicketStatuses(workspaceSlug);
  const table = useTableLayout("report.user-stats", TICKET_COLUMNS);
  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("DESC");
  const [status, setStatus] = useState("");
  const [openTicketId, setOpenTicketId] = useState<string | null>(null);
  const [ticketDirty, setTicketDirty] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const filterKey = JSON.stringify(filter);

  // Another set of tickets starts on its first page
  useEffect(() => { setPage(1); }, [filterKey]);

  useEffect(() => {
    listTickets(workspaceSlug, { ...filter, ...(status ? { statusIds: [status] } : {}), page, limit: 10, sortBy, sortOrder })
      .then((res) => { setTickets(res.items); setTotal(res.total); });
    // The filter is compared by its content
  }, [workspaceSlug, filterKey, page, sortBy, sortOrder, status, reloadKey]);

  const toggleSort = (key: string) => {
    if (sortBy === key) setSortOrder((o) => (o === "ASC" ? "DESC" : "ASC"));
    else { setSortBy(key); setSortOrder("ASC"); }
    setPage(1);
  };

  // A ticket changed in the sheet reloads the table, so its status reads right
  const closeTicket = () => {
    if (ticketDirty) setReloadKey((k) => k + 1);
    setOpenTicketId(null);
    setTicketDirty(false);
  };

  return (
    <>
      <div className="bg-surface border border-border-card rounded-xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border-card flex items-center justify-between">
          <p className="text-sm font-semibold text-heading">{title} ({total})</p>
          <div className="flex items-center gap-2">
            {controls}
            <select
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              className="text-sm bg-surface border border-border-card rounded px-2 py-1 text-body cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-500"
            >
              <option value="">{t("tickets.allStatuses")}</option>
              {filterableStatuses(ticketStatuses.statuses).map((s) => (
                <option key={s.id} value={s.id}>{ticketStatusLabel(s, t as (key: string) => string, lang)}</option>
              ))}
            </select>
          </div>
        </div>
        {/* Scrolls on its own, so wider columns never push the card's heading and pagination */}
        <div className="overflow-x-auto">
          <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full table-fixed", table.tableClassName)}>
            <thead>
              <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                {(col) => (
                  <ColumnHeader
                    key={col.key}
                    layout={table.headerProps(col.key)}
                    field={col.key}
                    sort={{ by: sortBy, order: sortOrder === "ASC" ? "asc" : "desc" }}
                    onSort={toggleSort}
                  >
                    {t(col.labelKey)}
                  </ColumnHeader>
                )}
              </LayoutHeaderRow>
            </thead>
            <tbody>
              {tickets.length === 0 && (
                <tr><td colSpan={table.columns.length + 1} className="px-4 py-8 text-center text-sm text-muted">{t("stats.noTickets")}</td></tr>
              )}
              {tickets.map((tk) => (
                <tr key={tk.id} className="border-b border-border-row hover:bg-surface-hover cursor-pointer transition-colors" onClick={() => setOpenTicketId(tk.id)}>
                  {table.columns.map((col) => (
                    <td key={col.key} className="px-4 py-2">
                      {col.key === "ticketNumber" && <span className="text-xs text-muted">{tk.ticketNumber}</span>}
                      {col.key === "name" && <span className="text-sm text-heading block truncate">{tk.name}</span>}
                      {col.key === "status" && <TicketStatusBadge status={statusOf(tk, ticketStatuses.byId)} size="xs" />}
                      {col.key === "priority" && <StatusBadge label={tEnum("priority", tk.priority)} color={tk.priority === "urgent" ? "red" : tk.priority === "high" ? "yellow" : "gray"} size="xs" />}
                      {col.key === "createdAt" && <span className="text-xs text-muted">{tk.createdAt ? formatDate(tk.createdAt) : "—"}</span>}
                    </td>
                  ))}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={total} limit={10} onPageChange={setPage} noun={t("pagination.tickets")} />
      </div>

      {openTicketId && (
        <Sheet closeLabel={t("common.close")} hideClose onClose={closeTicket}>
          <Suspense fallback={<PageLoader fullScreen={false} />}>
            <TicketDetailPage workspaceSlugProp={workspaceSlug} ticketIdProp={openTicketId} onClose={closeTicket} onDirtyChange={setTicketDirty} />
          </Suspense>
        </Sheet>
      )}
    </>
  );
}
