import { useId } from "react";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import useTranslation from "@modules/app/i18n/useTranslation";
import { outboundOffNote } from "@modules/workspace/domain/mailbox-sending";
import type { DefaultSenderView } from "@modules/workspace/domain/email-addresses";
import type { MailboxDraft } from "@modules/workspace/hooks/useMailboxDraft";
import type { MailboxFieldError as FieldError } from "@modules/workspace/domain/mailbox-form-steps";
import MailboxReplyForm from "./MailboxReplyForm";
import MailboxSentCopy from "./MailboxSentCopy";

interface Props {
  slug: string;
  draft: MailboxDraft;
  defaultSenderView: DefaultSenderView;
  onOpenDefaultSender?: () => void;
  /** In the add flow the receiving password comes from Inbound, not from what is saved */
  adding?: boolean;
  /** What the submit found wrong, to show next to its field */
  errors?: FieldError[];
  /** It is the workspace sender: it keeps sending through its own server (see MailboxReplyForm) */
  isWorkspaceSender?: boolean;
}

/**
 * The Outbound step: whether this mailbox emails its customers at all and, while it does, who they
 * see as the sender and through which server. Off, the form folds away but stays mounted, so turning
 * it on again shows it as it was left.
 */
export default function MailboxOutbound({ slug, draft, defaultSenderView, onOpenDefaultSender, adding, errors = [], isWorkspaceSender = false }: Props) {
  const { t } = useTranslation();
  const switchId = useId();
  const hintId = useId();
  const on = !draft.sendsNothing;
  const note = outboundOffNote(draft.isEdit, draft.outboundComplete);

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-4 rounded-lg border border-border-card px-3 py-3">
        <span id={switchId} className="text-sm text-body font-body-medium min-w-0">{t("emailAddresses.outbound.switch")}</span>
        <Switch checked={on} onChange={draft.setSendsToCustomers} labelledBy={switchId} describedBy={on ? undefined : hintId} />
      </div>
      {!on && (
        <div className="mb-4">
          <p id={hintId} className="text-xs text-amber-800 dark:text-amber-300">{t("emailAddresses.outbound.offHint")}</p>
          {note && <p className="text-xs text-muted mt-1">{t(note === "kept" ? "customerNotices.masterOffKept" : "emailAddresses.outbound.savedUnused")}</p>}
        </div>
      )}
      <div hidden={!on}>
        <MailboxReplyForm slug={slug} draft={draft} defaultSenderView={defaultSenderView} onOpenDefaultSender={onOpenDefaultSender} adding={adding} errors={errors} isWorkspaceSender={isWorkspaceSender} />
        {draft.sentCopyOffered && <MailboxSentCopy draft={draft} errors={errors} />}
      </div>
    </div>
  );
}
