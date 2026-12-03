import useTranslation from "@modules/app/i18n/useTranslation";
import { SUMMARY_SECTIONS, stepLabelKey, summaryChangeTarget, type SummarySection } from "@modules/workspace/domain/mailbox-form-steps";
import { mailboxSummaryBlocks, summaryReadInstant, summaryReplyFrom, type DefaultSenderView, type MailboxSummaryBlocks } from "@modules/workspace/domain/email-addresses";
import { sentCopySummary } from "@modules/workspace/domain/mailbox-sent-copy";
import type { MailboxDraft } from "@modules/workspace/hooks/useMailboxDraft";
import type { TranslationKey } from "@modules/app/i18n/translations";

/**
 * The summary of a form as it stands: when adding, the new mailbox; when editing, the mailbox as it
 * will be after saving, as the draft starts from the saved values and holds the edits on top.
 */
export function draftSummaryBlocks(draft: MailboxDraft, view: DefaultSenderView, t: (key: TranslationKey) => string, fmt: (iso: string) => string): MailboxSummaryBlocks {
  const address = draft.address.trim();
  return mailboxSummaryBlocks({
    address,
    withAliases: draft.addressMode === "aliases" && draft.acceptedAddresses.length > 0,
    folder: draft.imapFolder,
    readFrom: draft.readFrom,
    readFromInstant: summaryReadInstant(draft.readFrom, draft.readFromCustom, draft.mailbox?.readFrom, new Date()),
    startPaused: !draft.mailbox && draft.startPaused,
    // Saving an edit neither pauses nor resumes it
    isPaused: !!draft.mailbox && !draft.mailbox.isActive,
    customerNotices: { muted: draft.customerMuted },
    replyFrom: summaryReplyFrom(draft.sending, address, view, t("emailAddresses.installationService"), t("emailAddresses.thisAddress")),
    outboundComplete: draft.outboundComplete,
    sentCopy: sentCopySummary(draft.sentCopyOffered, draft.saveSentCopy, draft.sentFolder),
  }, t, fmt);
}

interface Props {
  blocks: MailboxSummaryBlocks;
  /** The mailbox sends nothing: the Triggers block's "Change" then leads to Outbound (see summaryChangeTarget) */
  sendsNothing: boolean;
  /** Opens the step a block describes */
  onChange: (step: SummarySection) => void;
}

/** The Review step: what the mailbox reads, how it sends and which events email the customer, each block with a "Change" link to its step. */
export default function MailboxSummary({ blocks, sendsNothing, onChange }: Props) {
  const { t } = useTranslation();

  return (
    <div>
      <ul className="space-y-2" aria-live="polite">
        {SUMMARY_SECTIONS.map((section) => {
          const name = t(stepLabelKey(section));
          return (
            <li key={section} className="rounded-lg border border-border-card px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h4 className="text-xs font-body-semibold text-heading">{name}</h4>
                <button
                  type="button"
                  onClick={() => onChange(summaryChangeTarget(section, sendsNothing))}
                  aria-label={t("emailAddresses.summary.changeLabel").replace("{section}", name)}
                  className="shrink-0 text-xs text-primary hover:underline cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("emailAddresses.summary.change")}
                </button>
              </div>
              {blocks[section].map((line) => (
                <p key={line} className="text-xs text-body mt-1 break-words">{line}</p>
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
