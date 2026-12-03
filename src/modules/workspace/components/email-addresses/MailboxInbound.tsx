import { useEffect, useId, useState } from "react";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import { DEFAULT_POLL_INTERVAL, inboundAdvancedChanged, inboundAdvancedSummary, pollEveryText, pollIntervalOptions, pollTooFrequent } from "@modules/workspace/domain/email-addresses";
import { advancedExpanded, type MailboxFieldError as FieldError } from "@modules/workspace/domain/mailbox-form-steps";
import type { MailboxDraft } from "@modules/workspace/hooks/useMailboxDraft";
import type { MailboxDto } from "../../services/mailbox.service";
import MailboxReceiveConnection from "./MailboxReceiveConnection";
import MailboxReceiveTickets from "./MailboxReceiveTickets";

interface Props {
  draft: MailboxDraft;
  /** The workspace's other mailboxes, to warn when one already reads the same inbox */
  otherMailboxes: MailboxDto[];
  /** What the last submit found wrong here; empty until the form is submitted */
  errors?: FieldError[];
}

/**
 * The Inbound step: the mail account it reads, which emails become tickets, and the rest of how it
 * is read, folded away under "Advanced" since the defaults fit almost every mailbox.
 */
export default function MailboxInbound({ draft, otherMailboxes, errors = [] }: Props) {
  const { t } = useTranslation();
  const accountId = useId();
  const ticketsId = useId();

  return (
    <div className="space-y-5">
      <section aria-labelledby={accountId}>
        <h4 id={accountId} className="text-xs font-body-semibold text-heading mb-2">{t("emailAddresses.inbound.account")}</h4>
        <MailboxReceiveConnection draft={draft} otherMailboxes={otherMailboxes} errors={errors} />
      </section>
      <section aria-labelledby={ticketsId}>
        <h4 id={ticketsId} className="text-xs font-body-semibold text-heading mb-2">{t("emailAddresses.inbound.tickets")}</h4>
        <MailboxReceiveTickets draft={draft} otherMailboxes={otherMailboxes} errors={errors} />
      </section>
      <InboundAdvanced draft={draft} errors={errors} />
    </div>
  );
}

/** Folder, interval and what happens to an email once it is a ticket, behind a disclosure button. */
function InboundAdvanced({ draft, errors }: { draft: MailboxDraft; errors: FieldError[] }) {
  const { t } = useTranslation();
  const regionId = useId();
  const summaryId = useId();
  const frequentNoteId = useId();
  const values = { imapFolder: draft.imapFolder, pollInterval: draft.pollInterval, postProcessAction: draft.postProcessAction };
  const changed = inboundAdvancedChanged(values);
  // What the admin chose with the button; null until then, so it follows the values
  const [choice, setChoice] = useState<boolean | null>(null);
  // A value that becomes not the default (a test picks another folder) opens it again, so the change is seen
  useEffect(() => {
    if (changed) setChoice(null);
  }, [changed]);
  const open = advancedExpanded(choice, changed, errors);
  const tooFrequent = pollTooFrequent(draft.pollInterval);
  const everyLabel = (seconds: number) => {
    const text = pollEveryText(seconds, t);
    return seconds === DEFAULT_POLL_INTERVAL ? `${text} (${t("emailAddresses.everyOption.recommended")})` : text;
  };

  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={regionId}
        aria-describedby={open ? undefined : summaryId}
        onClick={() => setChoice(!open)}
        className="flex items-center gap-1.5 text-xs font-body-semibold text-heading cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span aria-hidden="true" className={`inline-block transition-transform ${open ? "rotate-90" : ""}`}>›</span>
        {t("emailAddresses.inbound.advanced")}
      </button>
      {!open && <p id={summaryId} className="text-xs text-muted mt-1 ml-3.5 break-words">{inboundAdvancedSummary(values, t)}</p>}

      {/* Stays mounted while folded, so nothing typed in it is lost */}
      <div id={regionId} hidden={!open} className="mt-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
          <FormInput label={t("mailbox.folder")}>
            {draft.folders.length > 0 ? (
              <Select options={draft.folders} label={(f) => f} value={(f) => f === draft.imapFolder} onChange={draft.setImapFolder} ariaLabel={t("mailbox.folder")} />
            ) : (
              <Input value={draft.imapFolder} onChange={draft.setImapFolder} placeholder="INBOX" />
            )}
          </FormInput>
          <FormInput label={t("emailAddresses.checkEvery")}>
            <Select
              options={pollIntervalOptions(draft.mailbox?.pollInterval)}
              label={everyLabel}
              value={(s) => s === draft.pollInterval}
              onChange={draft.setPollInterval}
              ariaLabel={t("emailAddresses.checkEvery")}
              describedBy={tooFrequent ? frequentNoteId : undefined}
            />
            {tooFrequent && <p id={frequentNoteId} className="text-xs text-amber-800 dark:text-amber-300 mt-1">{t("emailAddresses.checkEveryTooOften")}</p>}
          </FormInput>
        </div>

        <FormInput label={t("mailbox.postProcess")} className="!mb-1">
          <Select
            options={["none", "mark-read", "move"]}
            label={(v) => t(`mailbox.postProcess.${v}` as any)}
            value={(v) => v === draft.postProcessAction}
            onChange={draft.setPostProcessAction}
            ariaLabel={t("mailbox.postProcess")}
          />
        </FormInput>
        <p className="text-xs text-muted mb-3">{t("mailbox.postProcessDesc")}</p>

        {draft.postProcessAction === "move" && (
          <FormInput label={t("mailbox.postProcessFolder")} className="!mb-1">
            <Input value={draft.postProcessFolder} onChange={draft.setPostProcessFolder} placeholder="Open Helpdesk/Processed" />
            <p className="text-xs text-muted mt-1">{t("mailbox.postProcessFolderDesc")}</p>
          </FormInput>
        )}
      </div>
    </section>
  );
}
