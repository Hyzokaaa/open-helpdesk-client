import RichContent from "@modules/shared/components/RichContent";
import { useEffect, useState } from "react";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { DeletedTicket, getDeletedTicket, personName } from "../services/deleted-items.service";

interface Props {
  ticketId: string;
  onClose: () => void;
  onRestore: (ticket: DeletedTicket) => void;
}

const html = (content: string) => <RichContent content={content} className="text-sm text-body leading-relaxed" />;

/** A deleted ticket as it was when deleted, to read before deciding to restore it: nothing changes here. */
export default function DeletedTicketSheet({ ticketId, onClose, onRestore }: Props) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [ticket, setTicket] = useState<DeletedTicket | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setTicket(null);
    setFailed(false);
    getDeletedTicket(ticketId).then(setTicket).catch(() => setFailed(true));
  }, [ticketId]);

  const facts = ticket
    ? [
        [t("deletedItems.col.workspace"), ticket.workspace.name],
        [t("deletedItems.reporter"), personName(ticket.reporter) ?? "—"],
        [t("deletedItems.assignee"), (ticket.assignees ?? []).map((p) => personName(p)).filter(Boolean).join(", ") || "—"],
        [t("deletedItems.createdOn"), ticket.createdAt ? formatDate(ticket.createdAt) : "—"],
        [t("workspaceDelete.deletedOn"), formatDate(ticket.deletedAt)],
        [t("deletedItems.col.deletedBy"), personName(ticket.deletedBy) ?? "—"],
      ]
    : [];

  return (
    <Sheet onClose={onClose} size="lg" closeLabel={t("common.close")}>
      {failed ? (
        <p className="text-sm text-danger p-6">{t("deletedItems.loadError")}</p>
      ) : !ticket ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : (
        <div className="p-6 space-y-5">
          <div>
            <p className="text-xs text-muted font-mono">{ticket.reference}</p>
            <h2 className="text-lg font-body-bold text-heading">{ticket.name}</h2>
            <p className="mt-2 inline-block text-xs rounded bg-surface-hover px-2 py-1 text-muted">{t("deletedItems.readOnly")}</p>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-sm">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-subtle">{label}</dt>
                <dd className="text-body">{value}</dd>
              </div>
            ))}
          </dl>

          <section>
            <h3 className="text-sm font-body-semibold text-heading mb-2">{t("deletedItems.description")}</h3>
            {ticket.description ? html(ticket.description) : <p className="text-sm text-muted">—</p>}
          </section>

          {ticket.attachments.length > 0 && (
            <section>
              <h3 className="text-sm font-body-semibold text-heading mb-2">{t("deletedItems.attachments")} ({ticket.attachments.length})</h3>
              <ul className="text-sm text-body list-disc pl-5">
                {ticket.attachments.map((a) => <li key={a.id}>{a.originalName}</li>)}
              </ul>
            </section>
          )}

          <section>
            <h3 className="text-sm font-body-semibold text-heading mb-2">{t("deletedItems.comments")} ({ticket.comments.length})</h3>
            {ticket.comments.length === 0 ? (
              <p className="text-sm text-muted">{t("deletedItems.noComments")}</p>
            ) : (
              <ol className="space-y-3">
                {ticket.comments.map((c) => (
                  <li key={c.id} className={c.internal ? "border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/20 rounded-lg p-3" : "border border-border-card rounded-lg p-3"}>
                    <p className="text-xs text-muted mb-1">
                      <span className="font-body-semibold text-heading">{personName(c.author) ?? "—"}</span>
                      {c.createdAt && <> · {formatDate(c.createdAt)}</>}
                      {c.internal && <> · <span className="font-body-semibold text-amber-900 dark:text-amber-200">{t("comment.internal")}</span></>}
                    </p>
                    {html(c.content)}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <div className="flex justify-end pt-2">
            <Button onClick={() => onRestore(ticket)}>{t("workspaceDelete.restore")}</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
