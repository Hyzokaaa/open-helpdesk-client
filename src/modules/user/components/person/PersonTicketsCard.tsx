import { useEffect, useState } from "react";
import { Link } from "react-router";
import Button from "@modules/app/modules/ui/components/Button/Button";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { TicketListItem, listTickets } from "@modules/ticket/services/ticket.service";
import { SettingCard } from "./PersonParts";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
const PAGE = 20;

interface Props {
  slug: string;
  userId: string;
  /** A contact's tickets are the ones they opened; someone on the team's, the ones they have. */
  by: "reporter" | "assignee";
}

/** The person's tickets in this workspace, newest first, a page at a time. */
export default function PersonTicketsCard({ slug, userId, by }: Props) {
  const { t, tEnum } = useTranslation();
  const formatDate = useFormatDate();
  const [items, setItems] = useState<TicketListItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listTickets(slug, { ...(by === "reporter" ? { reporterId: userId } : { assigneeId: userId }), sortBy: "createdAt", sortOrder: "DESC", page, limit: PAGE })
      .then((r) => { if (!alive) return; setItems((prev) => (page === 1 ? r.items : [...(prev ?? []), ...r.items])); setTotal(r.total); })
      .catch(() => { if (alive) setFailed(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [slug, userId, by, page]);

  const title = t(by === "reporter" ? "person.ticketsOpened" : "person.ticketsAssigned");

  return (
    <SettingCard title={total > 0 ? `${title} · ${total}` : title}>
      {failed ? (
        <p className="text-sm text-muted">{t("person.ticketsError")}</p>
      ) : !items ? (
        <div className="h-32 rounded bg-surface-hover animate-pulse" aria-busy="true" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">{t("person.noTickets")}</p>
      ) : (
        <>
          <ul className="divide-y divide-border-row -mx-2">
            {items.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  to={workspacePath(slug, `tickets/${ticket.id}`)}
                  className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 px-2 py-2.5 rounded-md hover:bg-surface-hover group"
                >
                  <span className="flex items-center gap-3 flex-1 min-w-0">
                    <span className="shrink-0 text-xs font-mono text-muted sm:w-24 truncate">{ticket.ticketNumber}</span>
                    <span className="flex-1 min-w-0 truncate text-sm text-heading group-hover:text-primary">{ticket.name}</span>
                  </span>
                  <span className="flex items-center gap-3 shrink-0">
                    <StatusBadge label={tEnum("status", ticket.status)} color="gray" size="xs" />
                    <span className="text-xs text-muted sm:w-36 sm:text-right">{ticket.createdAt ? formatDate(ticket.createdAt) : ""}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {items.length < total && (
            <div className="flex justify-center mt-3">
              <Button size="xs" color="light" loading={loading} onClick={() => setPage((p) => p + 1)}>{t("person.moreTickets")}</Button>
            </div>
          )}
        </>
      )}
    </SettingCard>
  );
}
