import { useId, useState } from "react";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import ServerLookupNote from "@modules/shared/components/ServerLookupNote";
import ConnectionTestResult from "@modules/workspace/components/ConnectionTestResult";
import type { MailboxDraft } from "@modules/workspace/hooks/useMailboxDraft";
import type { MailboxDto } from "../../services/mailbox.service";
import { errorFor, type MailboxFieldError as FieldError } from "@modules/workspace/domain/mailbox-form-steps";
import MailboxFieldError from "./MailboxFieldError";

interface Props {
  draft: MailboxDraft;
  /** The workspace's other mailboxes, to warn when one already reads the same inbox */
  otherMailboxes: MailboxDto[];
  /** What the last submit found wrong here; empty until the form is submitted */
  errors?: FieldError[];
}

/** The address and the IMAP account it is read from, with the connection test. */
export default function MailboxReceiveConnection({ draft, otherMailboxes, errors = [] }: Props) {
  const { t } = useTranslation();
  const { address, server, imapHost, imapUser, imapPass, encryption, mailbox } = draft;
  const addressErrorId = useId();
  const portErrorId = useId();
  const hostErrorId = useId();
  const userErrorId = useId();
  const passErrorId = useId();
  const testErrorId = useId();
  const err = (field: Parameters<typeof errorFor>[1]) => errorFor(errors, field);
  // Said once the field is left, not while a new address is still being typed (a saved one is checked at once)
  const [addressTouched, setAddressTouched] = useState(!!mailbox?.address);
  const addressLive = addressTouched && address.trim() !== "" && !draft.addressValid;
  const addressError = err("address");
  const addressInvalid = addressLive || !!addressError;
  const portInvalid = !draft.portValid;

  // Allowed on purpose (different filters or rules per mailbox), but never by accident
  const sharedInbox = otherMailboxes.find((m) =>
    (address.trim() && m.address?.toLowerCase() === address.trim().toLowerCase()) ||
    (imapHost.trim() && imapUser.trim() && m.imapHost?.toLowerCase() === imapHost.trim().toLowerCase() && m.imapUser?.toLowerCase() === imapUser.trim().toLowerCase()),
  );

  // Required fields carry the attribute too (the form is noValidate): the red asterisk alone is only a colour to screen readers
  return (
    <div>
      <FormInput label={t("mailbox.address")} required>
        <div data-mailbox-field="address" onBlur={() => setAddressTouched(true)}>
          <Input required autoComplete="off" placeholder="support@example.com" value={address} onChange={draft.setAddress} invalid={addressInvalid} describedBy={addressInvalid ? addressErrorId : undefined} />
        </div>
        {addressError
          ? <MailboxFieldError id={addressErrorId} error={addressError} />
          : addressLive && <p id={addressErrorId} className="text-xs text-red-600 dark:text-red-400 mt-1">{t("mailbox.invalidAddress")}</p>}
      </FormInput>
      {sharedInbox && (
        <p className="text-xs text-amber-700 dark:text-amber-300 -mt-2 mb-3">
          {t("mailbox.sharedInboxWarning").replace("{address}", sharedInbox.address)}
        </p>
      )}

      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <FormInput label={t("mailbox.imapHost")} required>
            <div data-mailbox-field="imapHost">
              <Input required placeholder="imap.example.com" value={imapHost} onChange={server.setHost} invalid={!!err("imapHost")} describedBy={err("imapHost") ? hostErrorId : undefined} />
            </div>
            <MailboxFieldError id={hostErrorId} error={err("imapHost")} />
            <ServerLookupNote searching={server.searching} note={server.note} />
          </FormInput>
        </div>
        <FormInput label={t("mailbox.imapPort")}>
          <div data-mailbox-field="imapPort">
            <Input value={server.port} onChange={server.setPort} placeholder="993" invalid={portInvalid} describedBy={portInvalid ? portErrorId : undefined} />
          </div>
          {portInvalid && <p id={portErrorId} className="text-xs text-red-600 dark:text-red-400 mt-1">{t("mailbox.invalidPort")}</p>}
        </FormInput>
      </div>

      <FormInput label={t("mailbox.encryption")}>
        <Select
          options={["tls", "tls-insecure", "none"]}
          label={(e) => t(`mailbox.encryption.${e}` as any)}
          value={(e) => e === encryption}
          onChange={draft.setEncryption}
        />
      </FormInput>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
        <FormInput label={t("mailbox.imapUser")} required>
          <div data-mailbox-field="imapUser">
            <Input required autoComplete="off" placeholder="support@example.com" value={imapUser} onChange={draft.setImapUser} invalid={!!err("imapUser")} describedBy={err("imapUser") ? userErrorId : undefined} />
          </div>
          <MailboxFieldError id={userErrorId} error={err("imapUser")} />
        </FormInput>
        <FormInput label={t("mailbox.imapPass")} required={!draft.keepsSavedPassword}>
          <div data-mailbox-field="imapPass">
            {/* Mail server credentials, never this app's: the browser must not fill them in (it marked the form as changed) */}
            <Input type="password" autoComplete="new-password" required={!draft.keepsSavedPassword} placeholder={draft.keepsSavedPassword ? t("savedPassword.placeholder") : ""} value={imapPass} onChange={draft.setImapPass} invalid={!!err("imapPass")} describedBy={err("imapPass") ? passErrorId : undefined} />
          </div>
          <MailboxFieldError id={passErrorId} error={err("imapPass")} />
          {mailbox && (mailbox.hasPassword !== false || mailbox.passwordUnreadable) && !draft.keepsSavedPassword && !imapPass && (
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">{t(mailbox.passwordUnreadable ? "savedPassword.unreadable" : "savedPassword.changed")}</p>
          )}
        </FormInput>
      </div>

      <div data-mailbox-field="test" className="flex flex-wrap items-center gap-3 mb-2">
        <Button size="xs" type="button" color="light" onClick={() => draft.testConnection(t("mailbox.testFailed"))} loading={draft.testing} disabled={!draft.canTest}>
          {t("mailbox.testConnection")}
        </Button>
        {!draft.canTest && !draft.testing && <p className="text-xs text-muted">{t("mailbox.testNeeds")}</p>}
        {draft.testResult && (
          <ConnectionTestResult result={draft.testResult} protocol="imap" host={imapHost} port={server.port} successText={t("mailbox.testSuccess")} failedText={t("mailbox.testFailed")} />
        )}
      </div>
      <MailboxFieldError id={testErrorId} error={err("test")} />
    </div>
  );
}
