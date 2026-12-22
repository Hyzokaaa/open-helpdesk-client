import { useId, useState } from "react";
import clsx from "clsx";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import ConnectionTestResult, { ConnectionErrorCode } from "@modules/workspace/components/ConnectionTestResult";
import { MAILBOX_SEND_MODES, MailboxSendMode, buildTestSenderBody, fromPreview, imapPasswordReusable, isValidPort, modesLockedBySender, sendModeOf, sendsAsOtherAddress, smtpPasswordSource, unavailableSendModes } from "@modules/workspace/domain/mailbox-sending";
import { mailErrorText } from "@modules/workspace/domain/mail-error-text";
import { isValidEmail } from "@modules/shared/domain/is-valid-email";
import type { MailboxDraft } from "@modules/workspace/hooks/useMailboxDraft";
import type { DefaultSenderView } from "@modules/workspace/domain/email-addresses";
import { testMailboxSender } from "../../services/mailbox.service";
import { errorFor, type MailboxField, type MailboxFieldError as FieldError } from "@modules/workspace/domain/mailbox-form-steps";
import MailboxFieldError from "./MailboxFieldError";

// Kinds whose explanation names the server tested: through the workspace server that one is not in this form
const NAMES_THE_SERVER: ConnectionErrorCode[] = ["tls-mismatch", "tls-required", "wrong-port", "host-not-found", "refused", "timeout"];

interface Props {
  slug: string;
  draft: MailboxDraft;
  /** Who sends as the default sender (see defaultSenderView): the same as the list's row says */
  defaultSenderView: DefaultSenderView;
  /** Opens the Default sender; without it (the create-workspace wizard) the links are left out */
  onOpenDefaultSender?: () => void;
  /** In the add flow the receiving password comes from Inbound, not from what is saved */
  adding?: boolean;
  /** What the submit found wrong, to show next to its field */
  errors?: FieldError[];
  /**
   * It is the workspace sender, which sends through this mailbox's own server: the other ways of
   * sending are off until another workspace sender is chosen (the server refuses them too)
   */
  isWorkspaceSender?: boolean;
}

/** The form of the Outbound step: who customers see when this mailbox replies, and through which server (SMTP). Folded away while it sends nothing. */
export default function MailboxReplyForm({ slug, draft, defaultSenderView, onOpenDefaultSender, adding, errors = [], isWorkspaceSender = false }: Props) {
  const { t } = useTranslation();
  const fmt = useFormatDate();
  const { sending, mailbox } = draft;
  const [testing, setTesting] = useState(false);
  // Kept in the draft: a passing test is what lets the mailbox be saved (see sendTestRequired)
  const testResult = draft.sendTestResult;
  const setTestResult = draft.setSendTestResult;
  // Pressing Test with the server incomplete says what is missing, on each field, instead of doing nothing
  const [testTried, setTestTried] = useState(false);
  const needsSenderId = useId();
  const portErrorId = useId();
  const hostErrorId = useId();
  const userErrorId = useId();
  const passErrorId = useId();
  const sameErrorId = useId();
  const testErrorId = useId();
  /** A field's error: what the submit found or, once Test was pressed, what it is missing now. */
  const fieldError = (field: MailboxField): FieldError | null => {
    const found = errorFor(errors, field);
    if (found || !testTried) return found;
    const missing = draft.sendingProblemList.find((p) => p.field === field);
    return missing ? ({ step: "outbound", ...missing } as FieldError) : null;
  };
  const hostError = fieldError("smtpHost");
  const portError = fieldError("smtpPort");
  const userError = fieldError("smtpUser");
  const passError = fieldError("smtpPass");
  const sameError = fieldError("sameAccount");
  const testError = errorFor(errors, "sendTest");
  // Said next to the field while typing; after a submit or a test, the field's error says it
  const portInvalid = !portError && sending.smtpPort.trim() !== "" && !isValidPort(sending.smtpPort);

  const mode = sending.sendMode;
  // A mailbox replies as the workspace's own sender or not at all: never as the installation
  const hasDefaultSender = defaultSenderView.kind === "own";
  // Without it, replying as the workspace sender sends nothing: said in the danger colour
  const defaultSendsNothing = !hasDefaultSender;
  const defaultFrom = defaultSenderView.kind === "own" ? defaultSenderView.from : "";
  const sameServer = imapPasswordReusable(sending.smtpHost, sending.imapHost);
  const passwordSource = smtpPasswordSource(mailbox, sending);
  const address = draft.address.trim();
  // Another address it sends as (a noreply…): what customers see, no alias replies, no copy kept here
  const sendsAsOther = mode === "own-smtp" && sendsAsOtherAddress(sending.fromAddress, address);
  const fromAddressInvalid = sendsAsOther && !isValidEmail(sending.fromAddress.trim());
  const sees = fromPreview(sending.fromName, sendsAsOther ? sending.fromAddress.trim().toLowerCase() : address, t("emailAddresses.thisAddress"));
  // A failure belongs to the way of sending that had it: shown while that is still the one chosen
  const showFailure = !!mailbox?.lastSendError && mode !== "workspace" && mode === sendModeOf(mailbox.sendMode);
  const failure = showFailure ? mailErrorText(mailbox!.lastSendError!, "smtp", t) : null;
  // Not offered without the workspace sender; one already chosen or saved stays, with its warning
  const unavailable = unavailableSendModes(defaultSenderView.kind, mode, mailbox);
  // Kept on its own server while it is the workspace sender: only a mode other than the one it has is locked
  const lockedBySender = modesLockedBySender(isWorkspaceSender, mode);
  const senderLockId = useId();

  const handleTest = async () => {
    setTestTried(true);
    if (draft.sendingBlocked) return;
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testMailboxSender(slug, buildTestSenderBody(mailbox, sending, { mailboxId: mailbox?.id, imapPass: draft.imapPass }));
      const errorCode = mode !== "own-smtp" && result.errorCode && NAMES_THE_SERVER.includes(result.errorCode) ? undefined : result.errorCode;
      setTestResult({ success: result.success, error: result.error, errorCode });
    } catch (err) {
      // A refused request (validation, permission, plan, server down) says why; that is what to show
      setTestResult({ success: false, error: (err as { message?: string }).message || t("emailAddresses.reply.testFailed") });
    } finally {
      setTesting(false);
    }
  };

  const link = (label: string) => onOpenDefaultSender && (
    <button type="button" className="text-primary hover:underline cursor-pointer" onClick={onOpenDefaultSender}>{label}</button>
  );

  const seesFor = (m: MailboxSendMode) => m === "workspace" && defaultSendsNothing
    ? t("emailAddresses.reply.defaultSendsNothing")
    : t(`emailAddresses.reply.mode.${m}Sees` as any).replace("{from}", m === "workspace" ? defaultFrom : sees);

  return (
    <div>
      {showFailure && (
        <div role="alert" className="mb-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300 break-words">
          <p className="font-body-semibold">
            {t("emailAddresses.reply.failedTitle")}{mailbox?.lastSendErrorAt ? ` · ${fmt(mailbox.lastSendErrorAt)}` : ""}
          </p>
          <p>{failure?.text}</p>
          {failure?.detail && <p className="text-xs opacity-80 mt-0.5">{t("connectionError.detail")}: {failure.detail}</p>}
        </div>
      )}
      {mode === "workspace" && !hasDefaultSender && (
        <div role="alert" className="mb-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          <p className="font-body-semibold">{t("emailAddresses.reply.noServerTitle")}</p>
          <p>{t("emailAddresses.reply.noServerText")} {link(t("emailAddresses.reply.setUpDefault"))}</p>
        </div>
      )}

      <fieldset className="mb-4">
        <legend className="text-xs font-body-semibold text-heading mb-2">{t("emailAddresses.reply.question")}</legend>
        <div className="space-y-2">
          {MAILBOX_SEND_MODES.map((m) => {
            const locked = lockedBySender.includes(m);
            const off = unavailable.includes(m) || locked;
            return (
              <label
                key={m}
                className={clsx(
                  "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors",
                  mode === m ? "border-primary bg-primary/5" : "border-border-card",
                  off ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-surface-hover",
                )}
              >
                <input
                  type="radio"
                  name={`send-mode-${mailbox?.id ?? "new"}`}
                  className="mt-1 accent-primary"
                  checked={mode === m}
                  disabled={off}
                  aria-describedby={locked ? senderLockId : off ? needsSenderId : undefined}
                  onChange={() => draft.changeSending({ sendMode: m })}
                />
                <span className="min-w-0">
                  <span className="text-sm text-body font-body-medium">{t(`emailAddresses.reply.mode.${m}` as any)}</span>
                  {m === "own-smtp" && (
                    <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-primary/10 text-primary align-middle">{t("emailAddresses.reply.recommended")}</span>
                  )}
                  {/* In the danger colour only while it is the one chosen: a disabled option is explained once, under the group */}
                  <span className={clsx("block text-xs mt-0.5 break-words", m === "workspace" && defaultSendsNothing && !off ? "text-red-600 dark:text-red-400 font-body-medium" : "text-muted")}>{seesFor(m)}</span>
                </span>
              </label>
            );
          })}
        </div>
        {lockedBySender.length > 0 && (
          <p id={senderLockId} className="text-xs text-body mt-2">
            {t("emailAddresses.reply.lockedBySender")}{" "}
            {onOpenDefaultSender && (
              <button type="button" className="text-primary font-body-medium hover:underline cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={onOpenDefaultSender}>
                {t("emailAddresses.reply.editDefault")}<span aria-hidden="true"> →</span>
              </button>
            )}
          </p>
        )}
        {/* Full opacity and outside the disabled options, so the way out is readable and reachable */}
        {unavailable.length > 0 && lockedBySender.length === 0 && (
          <p id={needsSenderId} className="text-xs text-amber-800 dark:text-amber-300 mt-2">
            {t("emailAddresses.reply.needsSender.one")}{" "}
            {onOpenDefaultSender && (
              <button type="button" className="text-primary font-body-medium hover:underline cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={onOpenDefaultSender}>
                {t("emailAddresses.reply.needsSender.link")}<span aria-hidden="true"> →</span>
              </button>
            )}
          </p>
        )}
      </fieldset>

      {mode === "own-smtp" && (
        <div className="mb-4 rounded-lg border border-border-card px-3 py-3">
          <div data-mailbox-field="sameAccount">
          <Checkbox
            checked={sending.sameAccount}
            disabled={!sending.sameAccount && !sameServer}
            onChange={(sameAccount) => draft.changeSending({ sameAccount })}
            label={t("emailAddresses.reply.sameAccount")}
            hint={!sending.sameAccount && !sameServer
              ? t("emailAddresses.reply.sameAccountOtherServer").replace("{host}", sending.imapHost || t("emailAddresses.incomingServer"))
              // Unticked, it says what ticking it would do, not what it does
              : t(!sending.sameAccount ? "emailAddresses.reply.sameAccountHintOff" : adding ? "emailAddresses.reply.sameAccountHintAdd" : "emailAddresses.reply.sameAccountHintEdit").replace("{user}", sending.imapUser || address || t("emailAddresses.receivingAccount"))}
            className="mb-3"
          />
          {sameError && <div className="-mt-2 mb-3"><MailboxFieldError id={sameErrorId} error={sameError} /></div>}
          </div>
          {draft.sameAccountDropped && (
            <p className="text-xs text-amber-700 dark:text-amber-300 -mt-1 mb-3">{t("emailAddresses.reply.sameAccountDropped").replace("{host}", sending.smtpHost)}</p>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <FormInput label={t("emailAddresses.reply.smtpHost")} required>
                <div data-mailbox-field="smtpHost">
                  {/* A generic example: the incoming server shown greyed out read as if it were filled in */}
                  <Input required value={sending.smtpHost} onChange={(smtpHost) => draft.changeSending({ smtpHost })} placeholder="smtp.example.com" invalid={!!hostError} describedBy={hostError ? hostErrorId : undefined} />
                </div>
                <MailboxFieldError id={hostErrorId} error={hostError} />
              </FormInput>
            </div>
            <FormInput label={t("mailbox.imapPort")} required>
              <div data-mailbox-field="smtpPort">
                <Input required value={sending.smtpPort} onChange={(smtpPort) => draft.changeSending({ smtpPort })} placeholder="587" invalid={portInvalid || !!portError} describedBy={portInvalid || portError ? portErrorId : undefined} />
              </div>
              {portInvalid && <p id={portErrorId} className="text-xs text-red-500 mt-1">{t("mailbox.invalidPort")}</p>}
              <MailboxFieldError id={portErrorId} error={portError} />
            </FormInput>
          </div>
          <FormInput label={t("mailbox.encryption")} className="!mb-1">
            <Select
              options={["tls", "tls-insecure", "none"]}
              label={(e) => t(`mailbox.encryption.${e}` as any)}
              value={(e) => e === sending.smtpEncryption}
              onChange={(smtpEncryption) => draft.changeSending({ smtpEncryption })}
            />
          </FormInput>
          {/* A password sent in plain text can be read by anyone on the way: allowed for a server on your own network, never silently */}
          {sending.smtpEncryption === "none" && (
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">{t("emailSender.plainPasswordWarning")}</p>
          )}

          {!sending.sameAccount && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              <FormInput label={t("emailAddresses.reply.smtpUser")} required className="!mb-0">
                <div data-mailbox-field="smtpUser">
                  <Input required autoComplete="off" value={sending.smtpUser} onChange={(smtpUser) => draft.changeSending({ smtpUser })} placeholder="user@example.com" invalid={!!userError} describedBy={userError ? userErrorId : undefined} />
                </div>
                <MailboxFieldError id={userErrorId} error={userError} />
              </FormInput>
              <FormInput label={t("emailAddresses.reply.smtpPass")} required={passwordSource === "missing"} className="!mb-0">
                <div data-mailbox-field="smtpPass">
                <Input
                  type="password"
                  autoComplete="new-password"
                  required={passwordSource === "missing"}
                  value={sending.smtpPass}
                  onChange={(smtpPass) => draft.changeSending({ smtpPass })}
                  placeholder={passwordSource === "saved" ? t("savedPassword.placeholder") : ""}
                  invalid={!!passError}
                  describedBy={passError ? passErrorId : undefined}
                />
                </div>
                <MailboxFieldError id={passErrorId} error={passError} />
                {passwordSource === "missing" && mailbox?.hasSmtpPassword && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">{t(mailbox.smtpPasswordUnreadable ? "savedPassword.unreadable" : "savedPassword.changed")}</p>
                )}
              </FormInput>
            </div>
          )}
        </div>
      )}

      {mode === "workspace" && hasDefaultSender && (
        <p className="mb-4 rounded-lg border border-border-card px-3 py-2.5 text-xs text-body">
          {t("emailAddresses.reply.defaultBox")} {link(t("emailAddresses.reply.editDefault"))}
        </p>
      )}

      {mode === "own-smtp" && (
        <FormInput label={t("emailAddresses.reply.fromAddress")} className="!mb-4">
          <Input
            value={sending.fromAddress}
            onChange={(fromAddress) => draft.changeSending({ fromAddress })}
            placeholder={address || t("emailAddresses.thisAddress")}
            aria-invalid={fromAddressInvalid || undefined}
          />
          <p className={clsx("text-xs mt-1 break-words", fromAddressInvalid ? "text-red-600 dark:text-red-400" : "text-muted")}>
            {fromAddressInvalid ? t("emailAddresses.reply.fromAddressInvalid") : sendsAsOther ? t("emailAddresses.reply.fromAddressOther").replace("{address}", address) : t("emailAddresses.reply.fromAddressHint")}
          </p>
        </FormInput>
      )}
      {mode !== "workspace" && !sendsAsOther && draft.addressMode === "aliases" && (
        <Checkbox
          checked={sending.replyFromAlias}
          onChange={(replyFromAlias) => draft.changeSending({ replyFromAlias })}
          label={t("emailAddresses.reply.fromAlias")}
          hint={t("emailAddresses.reply.fromAliasHint")}
          className="mb-4"
        />
      )}
      {mode !== "workspace" && (
        <FormInput label={t("emailAddresses.reply.fromName")} className="!mb-1">
          <Input value={sending.fromName} onChange={(fromName) => draft.changeSending({ fromName })} placeholder={t("emailAddresses.reply.fromNamePlaceholder")} />
        </FormInput>
      )}
      {/* Who customers see; replying as a workspace sender that does not exist is said once, in the alert above */}
      {!(mode === "workspace" && defaultSendsNothing) && (
        <p className="text-xs mb-4 break-words text-muted" aria-live="polite">
          {t("emailAddresses.reply.preview").replace("{from}", mode === "workspace" ? defaultFrom : sees)}
        </p>
      )}

      {mode !== "workspace" && (
        <div className="mb-4">
          <div data-mailbox-field="sendTest" className="flex items-center gap-3 flex-wrap">
            <Button size="xs" type="button" color="light" onClick={handleTest} loading={testing}>
              {t("emailAddresses.reply.test")}
            </Button>
            {testResult && (
              <ConnectionTestResult
                result={testResult}
                protocol="smtp"
                host={sending.smtpHost}
                port={sending.smtpPort}
                successText={mode === "own-smtp" ? t("emailAddresses.reply.testSuccessOwn").replace("{host}", sending.smtpHost) : t("emailAddresses.reply.testSuccessRelay")}
                failedText={t("emailAddresses.reply.testFailed")}
              />
            )}
          </div>
          <MailboxFieldError id={testErrorId} error={testError} />
          {/* Said up front, so the test asked for on saving is not a surprise */}
          {draft.requireSendTest && !testResult?.success && !testError && <p className="text-xs text-muted mt-2">{t("emailAddresses.reply.testRequired")}</p>}
          <p className="text-xs text-muted mt-2">{t("emailAddresses.reply.neverOther")}</p>
        </div>
      )}

      {mode !== "workspace" && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer text-body">{t("emailAddresses.reply.spamSummary")}</summary>
          <p className="mt-1.5">{t("emailAddresses.reply.spamText")}</p>
        </details>
      )}
    </div>
  );
}
