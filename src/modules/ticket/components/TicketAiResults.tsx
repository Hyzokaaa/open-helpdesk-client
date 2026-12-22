import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { sanitizeHtml } from "@modules/app/security/sanitize-html";
import {
  AI_TEXT_MAX_LENGTH,
  listTicketAiResults,
  removeTicketAiResult,
  requestTicketAiResult,
  shareTicketAiResult,
  type TicketAiResult,
} from "@modules/ai/services/ai.service";
import { updateTicket } from "../services/ticket.service";

interface Props {
  workspaceSlug: string;
  ticketId: string;
  /** The description as it is now: the results shown are the ones made of it. */
  description: string;
  /** The language a translation goes to: the reader's. */
  language: string;
  /** Whether they handle the ticket: only then can they ask the AI. */
  canAsk: boolean;
  /** Whether they may edit the description: to use a result as it, or remove a shared one. */
  canEditDescription: boolean;
  /** Who asked for a shared result, by name. */
  nameOf: (userId: string) => string | null | undefined;
  /** After a result became the description. */
  onDescriptionChanged: () => void;
}

/**
 * The AI on a ticket's description, for agents. What someone asks for is theirs alone until they share
 * it with the other agents; using one as the description is an edit like any other.
 */
export default function TicketAiResults({ workspaceSlug, ticketId, description, language, canAsk, canEditDescription, nameOf, onDescriptionChanged }: Props) {
  const { t } = useTranslation();
  const [results, setResults] = useState<TicketAiResult[]>([]);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<TicketAiResult | null>(null);

  const load = useCallback(() => {
    listTicketAiResults(workspaceSlug, ticketId).then(setResults).catch(() => setResults([]));
  }, [workspaceSlug, ticketId]);
  // Again when the description changes: results of the old text no longer apply
  useEffect(load, [load, description]);

  const actions = [
    { key: "improve", kind: "improve" as const, label: t("ticketDetail.aiImprove") },
    { key: `translate:${language}`, kind: "translate" as const, language, label: t("ticketDetail.aiTranslate") },
  ];

  const ask = async (action: (typeof actions)[number]) => {
    if (asking) return;
    if (description.length > AI_TEXT_MAX_LENGTH) {
      toast.error(t("ticketDetail.aiTextTooLong"));
      return;
    }
    setAsking(action.key);
    try {
      await requestTicketAiResult(workspaceSlug, ticketId, action.kind, "language" in action ? action.language : undefined);
      load();
    } catch (error) {
      // A refusal the app already explained (e.g. the AI allowance) gets no second message
      if (!(error as HttpResponseError)?.handled) toast.error(t("ticketDetail.aiFailed"));
    } finally {
      setAsking(null);
    }
  };

  const run = async (resultId: string, work: () => Promise<void>) => {
    setBusy(resultId);
    try {
      await work();
      load();
    } catch {
      toast.error(t("ticketDetail.aiFailed"));
    } finally {
      setBusy(null);
    }
  };

  const useAsDescription = async () => {
    if (!replacing) return;
    const chosen = replacing;
    setBusy(chosen.id);
    try {
      await updateTicket(workspaceSlug, ticketId, { description: chosen.result });
      setReplacing(null);
      onDescriptionChanged();
    } catch {
      toast.error(t("ticketDetail.aiFailed"));
    } finally {
      setBusy(null);
    }
  };

  const title = (r: TicketAiResult) => {
    if (r.kind === "improve") return t("ticketDetail.aiImproved");
    const name = r.language ? new Intl.DisplayNames([language], { type: "language" }).of(r.language) : null;
    return name ? `${t("ticketDetail.aiTranslated")} · ${name}` : t("ticketDetail.aiTranslated");
  };

  const whose = (r: TicketAiResult) => {
    if (!r.shared) return t("ticketDetail.aiOnlyYou");
    if (r.mine) return t("ticketDetail.aiSharedByYou");
    const name = r.userId ? nameOf(r.userId) : null;
    return name ? `${t("ticketDetail.aiSharedBy")} ${name}` : t("ticketDetail.aiShared");
  };

  return (
    <>
      {canAsk && (
        <div className="flex gap-3 mt-3 pt-3 border-t border-border-row">
          {actions.map((action) => (
            <button
              key={action.key}
              onClick={() => ask(action)}
              disabled={!!asking}
              className="text-exs text-muted hover:text-primary transition-colors cursor-pointer flex items-center gap-1"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
              </svg>
              {asking === action.key ? t("ticketDetail.aiProcessing") : action.label}
            </button>
          ))}
        </div>
      )}
      {results.map((r) => (
        <div key={r.id} data-ai-result={r.id} className="mt-3 p-3 bg-primary-50 dark:bg-primary-950/20 border border-primary-200 dark:border-primary-800 rounded-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p className="text-exs font-body-semibold text-primary">
              {title(r)} <span className="font-body text-muted">· {whose(r)}</span>
            </p>
            <div className="flex items-center gap-3">
              {r.mine && (
                <button
                  onClick={() => run(r.id, () => shareTicketAiResult(workspaceSlug, ticketId, r.id, !r.shared))}
                  disabled={busy === r.id}
                  className="text-exs text-muted hover:text-primary cursor-pointer"
                >
                  {r.shared ? t("ticketDetail.aiUnshare") : t("ticketDetail.aiShare")}
                </button>
              )}
              {canEditDescription && (
                <button onClick={() => setReplacing(r)} disabled={busy === r.id} className="text-exs text-muted hover:text-primary cursor-pointer">
                  {t("ticketDetail.aiUseAsDescription")}
                </button>
              )}
              {(r.mine || (r.shared && canEditDescription)) && (
                <button
                  onClick={() => run(r.id, () => removeTicketAiResult(workspaceSlug, ticketId, r.id))}
                  disabled={busy === r.id}
                  className="text-exs text-muted hover:text-danger cursor-pointer"
                >
                  {t("ticketDetail.aiRemove")}
                </button>
              )}
            </div>
          </div>
          {/* The description is HTML and the AI keeps it: shown like the description, sanitised; plain results stay text */}
          {/<\/?[a-z][^>]*>/i.test(r.result) ? (
            <div className="text-sm text-body leading-relaxed break-words overflow-hidden tiptap" dangerouslySetInnerHTML={{ __html: sanitizeHtml(r.result) }} />
          ) : (
            <p className="text-sm text-body whitespace-pre-wrap">{r.result}</p>
          )}
        </div>
      ))}
      {replacing && (
        <ConfirmModal
          title={t("ticketDetail.aiUseAsDescriptionTitle")}
          message={t("ticketDetail.aiUseAsDescriptionMessage")}
          confirmLabel={t("ticketDetail.aiUseAsDescription")}
          busy={busy === replacing.id}
          onConfirm={useAsDescription}
          onCancel={() => setReplacing(null)}
        />
      )}
    </>
  );
}
