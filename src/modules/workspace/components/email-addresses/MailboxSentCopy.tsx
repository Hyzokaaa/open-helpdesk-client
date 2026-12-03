import { useId } from "react";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { errorFor, type MailboxFieldError as FieldError } from "@modules/workspace/domain/mailbox-form-steps";
import { sentFolderOptions, showsProviderNote } from "@modules/workspace/domain/mailbox-sent-copy";
import { mailErrorText } from "@modules/workspace/domain/mail-error-text";
import type { MailboxDraft } from "@modules/workspace/hooks/useMailboxDraft";
import MailboxFieldError from "./MailboxFieldError";

interface Props {
  draft: MailboxDraft;
  errors: FieldError[];
}

/**
 * Outbound's last part: saving a copy of what the mailbox sends in its Sent folder, so the replies
 * show in that mailbox in the team's email app. Only shown while it sends as itself (see sentCopyOffered).
 */
export default function MailboxSentCopy({ draft, errors }: Props) {
  const { t } = useTranslation();
  const fmt = useFormatDate();
  const errorId = useId();
  const { sending, mailbox } = draft;
  const folderError = errorFor(errors, "sentFolder");
  // "" stands for "Detect automatically", always first: Select reads a null option as nothing chosen
  const options: string[] = ["", ...sentFolderOptions(draft.folders, draft.sentFolder)];
  const optionLabel = (folder: string) => folder
    || (draft.detectedSentFolder ? t("emailAddresses.sentCopy.detectWith").replace("{folder}", draft.detectedSentFolder) : t("emailAddresses.sentCopy.detect"));
  // The last copy that failed, while copies are still saved: the card's amber line leads here
  const lastFailure = draft.saveSentCopy && mailbox?.lastSentCopyError ? mailErrorText(mailbox.lastSentCopyError, "imap", t) : null;

  return (
    // Its own space under the spam disclosure above, which has no margin of its own
    <div data-mailbox-field="sentFolder" className="mt-4 mb-4 rounded-lg border border-border-card px-3 py-3">
      {/* Why it is there goes with the box itself, the provider note after it */}
      <Checkbox
        checked={draft.saveSentCopy}
        onChange={draft.setSaveSentCopy}
        label={t("emailAddresses.sentCopy.label")}
        hint={
          <>
            {t("emailAddresses.sentCopy.hint")}
            {showsProviderNote(sending.sendMode, sending.smtpHost) && <span className="block mt-0.5">{t("emailAddresses.sentCopy.providerNote")}</span>}
          </>
        }
      />
      {lastFailure && (
        <div className="text-xs text-amber-700 dark:text-amber-300 mt-2 break-words">
          <p>
            {t("emailAddresses.sentCopy.lastFailed")
              .replace("{date}", mailbox?.lastSentCopyErrorAt ? ` · ${fmt(mailbox.lastSentCopyErrorAt)}` : "")
              .replace("{error}", lastFailure.text)}
          </p>
          {lastFailure.detail && <p className="text-muted mt-0.5">{t("connectionError.detail")}: {lastFailure.detail}</p>}
        </div>
      )}
      {draft.saveSentCopy && (
        <FormInput label={t("emailAddresses.sentCopy.folder")} className="!mb-0 mt-3">
          <Select
            options={options}
            label={optionLabel}
            value={(folder) => folder === (draft.sentFolder ?? "")}
            onChange={(folder) => draft.setSentFolder(folder || null)}
            describedBy={folderError ? errorId : undefined}
          />
          <MailboxFieldError id={errorId} error={folderError} />
        </FormInput>
      )}
    </div>
  );
}
