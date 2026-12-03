import { useEffect, useId, useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import useMailServerField from "@modules/shared/hooks/useMailServerField";
import ServerLookupNote from "@modules/shared/components/ServerLookupNote";
import ConnectionTestResult, { ConnectionTestOutcome } from "@modules/workspace/components/ConnectionTestResult";
import { savedPasswordApplies } from "@modules/workspace/domain/saved-password";
import { isValidPort } from "@modules/workspace/domain/mailbox-sending";
import { defaultSenderView, fromPreviewOrEmpty, initialSenderChoice, senderEligibleMailboxes, senderMailboxLabel, type SenderSource } from "@modules/workspace/domain/email-addresses";
import { EmailSenderDto, getEmailSender, saveEmailSender, deleteEmailSender, testEmailSender, resolveMailServer } from "../../services/email-sender.service";
import type { MailboxDto } from "../../services/mailbox.service";

interface Props {
  slug: string;
  sender: EmailSenderDto | null;
  /** The workspace's mailboxes: the ones that send with their own server can be the sender */
  mailboxes: MailboxDto[];
  /** Whether the installation can send email itself, which is what is used without this server */
  installationSends: boolean;
  onSaved: (sender: EmailSenderDto | null) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

/** A refusal the server explains with a code, in the user's language; else its own words. */
const errorMessage = (err: unknown, t: (key: any) => string, fallback: string) => {
  const e = err as { code?: string; message?: string };
  if (e?.code === "mailbox-cannot-be-workspace-sender") return t("emailAddresses.default.mailboxCannotBeSender");
  return e?.message || fallback;
};

/**
 * The workspace sender: what notices to the team, invitations, and portal and dashboard tickets send
 * with, what addresses replying as the workspace sender use, and the server of addresses sent
 * through the workspace server. It sends as one of the mailboxes (with that mailbox's server, as it
 * is at each email), or through a server of its own (an external relay, say).
 */
export default function DefaultSenderSheet({ slug, sender, mailboxes, installationSends, onSaved, onCancel, onDirtyChange }: Props) {
  const { t } = useTranslation();
  const isEdit = !!sender;
  // As the list says it: on while it has a server to send with (its mailbox's, or its own)
  const savedView = defaultSenderView(sender, { emailConfigured: installationSends });
  const savedSource: SenderSource | null = sender?.mailbox ? "mailbox" : sender ? "own" : null;
  // Its own server is saved and in use (not one kept while it sends as a mailbox, nor none at all)
  const ownSaved = savedSource === "own" && !!sender?.smtpHost?.trim();

  const eligible = senderEligibleMailboxes(mailboxes);
  const [initial] = useState(() => initialSenderChoice(sender, eligible));
  const [source, setSource] = useState<SenderSource>(initial.source);
  const [mailboxId, setMailboxId] = useState<string | null>(initial.mailboxId);
  const chosenMailbox = eligible.find((m) => m.id === mailboxId) ?? null;
  const usingMailbox = source === "mailbox" && !!chosenMailbox;

  const [fromName, setFromName] = useState(sender?.fromName || "");
  const [fromEmail, setFromEmail] = useState(sender?.fromEmail || "");
  const [smtpLogin, setSmtpLogin] = useState(sender?.smtpUser || "");
  const [password, setPassword] = useState("");
  // Host and port follow the login's domain unless typed (see useMailServerField)
  const server = useMailServerField({
    address: smtpLogin,
    kind: "smtp",
    resolve: (domain) => resolveMailServer(slug, domain),
    saved: sender?.smtpHost ? { address: sender.smtpUser, host: sender.smtpHost, port: sender.smtpPort } : undefined,
  });
  const { host: smtpHost, setHost: setSmtpHost, port: smtpPort, setPort: setSmtpPort } = server;
  const [encryption, setEncryption] = useState(sender?.encryption ?? "tls");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestOutcome | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);

  const ownDirty = isEdit
    ? fromName !== (sender?.fromName || "") || fromEmail !== (sender?.fromEmail || "") || smtpLogin !== (sender?.smtpUser || "") || password !== "" || smtpHost !== (sender?.smtpHost || "") || smtpPort !== String(sender?.smtpPort ?? "587") || encryption !== (sender?.encryption ?? "tls")
    : smtpLogin.trim() !== "" || password.trim() !== "";
  const choiceChanged = source !== initial.source || (source === "mailbox" && mailboxId !== initial.mailboxId);
  const isDirty = choiceChanged || (source === "own" && ownDirty);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty]);

  const resolvedHost = smtpHost.trim();
  // An empty password field means the saved one only while the server and user stay the same
  // (and only when there is one: a sender saved without a password has nothing to keep)
  const keepsSavedPassword = savedPasswordApplies(sender?.hasPassword ? { host: sender.smtpHost, user: sender.smtpUser, unreadable: sender.passwordUnreadable } : null, { host: resolvedHost, user: smtpLogin });
  // Checked here: "abc" used to be tested against 587 while the result named "port abc", and 99999 came back as a raw error
  const portValid = isValidPort(smtpPort);
  const resolvedPort = Number(smtpPort.trim());
  const portErrorId = useId();
  const sourceName = useId();
  const noEligibleId = useId();
  const usesMailboxId = useId();

  useEffect(() => {
    setTestResult(null);
  }, [smtpLogin, password, smtpHost, smtpPort, encryption, source, mailboxId]);

  const canTestOwn = !!(smtpLogin.trim() && resolvedHost && (password || keepsSavedPassword)) && portValid;
  const canTest = source === "mailbox" ? usingMailbox : canTestOwn;
  // A mailbox already sends with its server: linking it needs no test. A new server is only saved
  // once it signed in, otherwise every email would fail
  const canSave = source === "mailbox"
    ? usingMailbox && !(savedSource === "mailbox" && mailboxId === sender?.mailboxId)
    : canTestOwn && (testResult?.success || ownSaved) && (ownDirty || savedSource !== "own");
  const preview = fromPreviewOrEmpty(fromName, fromEmail || smtpLogin);
  const testedHost = usingMailbox ? chosenMailbox?.smtpHost ?? "" : resolvedHost;
  const testedPort = usingMailbox ? String(chosenMailbox?.smtpPort ?? "") : String(resolvedPort);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = usingMailbox
        ? await testEmailSender(slug, { mailboxId: chosenMailbox!.id })
        : await testEmailSender(slug, { smtpHost: resolvedHost, smtpPort: resolvedPort, smtpUser: smtpLogin, smtpPass: password || "__keep__", encryption });
      setTestResult(result);
    } catch (err) {
      // A refused request (validation, permission, plan, server down) says why; that is what to show
      setTestResult({ success: false, error: errorMessage(err, t, t("emailAddresses.reply.testFailed")) });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      if (usingMailbox) {
        await saveEmailSender(slug, { mailboxId: chosenMailbox!.id });
        toast.success(t("emailAddresses.default.savedMailbox").replace("{address}", senderMailboxLabel(chosenMailbox!)));
      } else {
        await saveEmailSender(slug, {
          smtpHost: resolvedHost,
          smtpPort: resolvedPort,
          smtpUser: smtpLogin,
          smtpPass: password,
          smtpFrom: smtpLogin,
          encryption,
          fromName: fromName || null,
          fromEmail: fromEmail || null,
        });
        toast.success(t("emailAddresses.default.saved").replace("{host}", resolvedHost));
      }
      onSaved(await getEmailSender(slug));
    } catch (err) {
      toast.error(t("emailAddresses.saveFailed").replace("{error}", errorMessage(err, t, t("emailAddresses.noAnswer"))));
    } finally {
      setSaving(false);
    }
  };

  const handleStop = async () => {
    setStopping(true);
    setStopError(null);
    try {
      await deleteEmailSender(slug);
      toast.success(t("emailAddresses.default.stopped"));
      onSaved(null);
    } catch (err) {
      setStopError(t("emailAddresses.default.stopFailed").replace("{error}", (err as { message?: string }).message || t("emailAddresses.noAnswer")));
    } finally {
      setStopping(false);
    }
  };

  const sourceOption = (value: SenderSource, label: string, hint: string | null, disabled = false, describedBy?: string) => (
    <label
      className={clsx(
        "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors",
        source === value ? "border-primary bg-primary/5" : "border-border-card",
        disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-surface-hover",
      )}
    >
      <input
        type="radio"
        name={sourceName}
        className="mt-1 accent-primary"
        checked={source === value}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={() => setSource(value)}
      />
      <span className="min-w-0">
        <span className="text-sm text-body font-body-medium">{label}</span>
        {hint && <span className="block text-xs text-muted mt-0.5 break-words">{hint}</span>}
      </span>
    </label>
  );

  return (
    <form onSubmit={handleSave} onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
      <h2 className="text-lg font-body-bold text-heading mb-1">{t("emailAddresses.default.label")}</h2>
      <p className="text-sm text-muted mb-5">{t("emailAddresses.default.description")}</p>

      <div className="rounded-lg bg-surface-active px-3 py-2.5 mb-3 text-xs text-body">
        {savedView.kind === "own" ? (
          <>
            <p className="flex items-center gap-2 font-body-semibold"><span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />{t("emailAddresses.default.onTitle")}</p>
            <p className="mt-1 break-all">{t("emailAddresses.default.onText").replace("{from}", savedView.from)}</p>
            {savedView.mailbox && <p className="mt-1 break-all text-muted">{t("emailAddresses.default.viaMailbox").replace("{address}", savedView.mailbox)}</p>}
          </>
        ) : (
          <>
            <p className="flex items-center gap-2 font-body-semibold">
              <span className="w-2 h-2 rounded-full bg-gray-400 shrink-0" />
              {t(installationSends ? "emailAddresses.default.installation" : "emailAddresses.default.noService")}
            </p>
            <p className="mt-1">{t("emailAddresses.default.offText")}</p>
          </>
        )}
      </div>

      <div className="rounded-lg border border-border-card px-3 py-2.5 mb-5 text-xs text-body">
        <p className="font-body-semibold">{t("emailAddresses.default.usedFor")}</p>
        <ul className="list-disc pl-5 mt-1 space-y-0.5">
          <li>{t("emailAddresses.default.usedForTeam")}</li>
          <li>{t("emailAddresses.default.usedForPortal")}</li>
          <li>{t("emailAddresses.default.usedForAddresses")}</li>
          <li>{t("emailAddresses.default.usedForRelay")}</li>
        </ul>
      </div>

      <fieldset className="mb-4">
        <legend className="text-xs font-body-semibold text-heading mb-2">{t("emailAddresses.default.source")}</legend>
        <div className="space-y-2">
          {sourceOption("mailbox", t("emailAddresses.default.sourceMailbox"), null, eligible.length === 0, eligible.length === 0 ? noEligibleId : undefined)}
          {sourceOption("own", t("emailAddresses.default.sourceOwn"), t("emailAddresses.default.sourceOwnHint"))}
        </div>
        {/* Outside the disabled option, at full opacity, so the reason is readable */}
        {eligible.length === 0 && <p id={noEligibleId} className="text-xs text-muted mt-2">{t("emailAddresses.default.noEligible")}</p>}
      </fieldset>

      {source === "mailbox" ? (
        <>
          <FormInput label={t("emailAddresses.default.mailbox")} required>
            <Select
              options={eligible}
              label={(m) => senderMailboxLabel(m)}
              value={(m) => m.id === mailboxId}
              onChange={(m) => setMailboxId(m.id)}
              describedBy={chosenMailbox ? usesMailboxId : undefined}
            />
          </FormInput>
          {chosenMailbox && (
            <p id={usesMailboxId} className="text-xs text-muted -mt-2 mb-4 break-all">{t("emailAddresses.default.usesMailbox").replace("{address}", chosenMailbox.address)}</p>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <FormInput label={t("emailSender.fromName")} className="!mb-1">
              <Input value={fromName} onChange={setFromName} placeholder="IT Support" />
            </FormInput>
            <FormInput label={t("emailSender.fromEmail")} className="!mb-1">
              <Input value={fromEmail} onChange={setFromEmail} placeholder={smtpLogin || "support@company.com"} type="email" />
            </FormInput>
          </div>
          <p className="text-xs text-muted mb-4 break-all" aria-live="polite">{t("emailAddresses.reply.preview").replace("{from}", preview || "…")}</p>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <FormInput label={t("emailAddresses.reply.smtpHost")} required>
                <Input value={smtpHost} onChange={setSmtpHost} placeholder="smtp.example.com" />
                <ServerLookupNote searching={server.searching} note={server.note} />
              </FormInput>
            </div>
            <FormInput label={t("emailSender.smtpPort")}>
              <Input value={smtpPort} onChange={setSmtpPort} placeholder="587" invalid={!portValid} describedBy={portValid ? undefined : portErrorId} />
              {!portValid && <p id={portErrorId} className="text-exs text-red-500 mt-1">{t("mailbox.invalidPort")}</p>}
            </FormInput>
          </div>
          <FormInput label={t("mailbox.encryption")}>
            <Select
              options={["tls", "tls-insecure", "none"]}
              label={(e) => t(`mailbox.encryption.${e}` as any)}
              value={(e) => e === encryption}
              onChange={setEncryption}
            />
          </FormInput>
          {/* A password sent in plain text can be read by anyone on the way: allowed for a server on your own network, never silently */}
          {encryption === "none" && (password || isEdit) && (
            <p className="text-exs text-amber-700 dark:text-amber-300 -mt-2 mb-3">{t("emailSender.plainPasswordWarning")}</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FormInput label={t("emailSender.smtpUser")} required>
              <Input autoComplete="off" value={smtpLogin} onChange={setSmtpLogin} placeholder="user@company.com" />
            </FormInput>
            <FormInput label={t("emailSender.password")} required={!keepsSavedPassword}>
              <Input autoComplete="new-password" value={password} onChange={setPassword} placeholder={keepsSavedPassword ? t("savedPassword.placeholder") : ""} type="password" />
              {isEdit && (sender?.hasPassword || sender?.passwordUnreadable) && !keepsSavedPassword && !password && <p className="text-exs text-amber-700 dark:text-amber-300 mt-1">{t(sender?.passwordUnreadable ? "savedPassword.unreadable" : "savedPassword.changed")}</p>}
            </FormInput>
          </div>
        </>
      )}

      <div className="flex items-center gap-3 flex-wrap mb-1">
        <Button size="xs" type="button" color="light" onClick={handleTest} loading={testing} disabled={!canTest}>
          {t("emailAddresses.reply.test")}
        </Button>
        {testResult && (
          <ConnectionTestResult result={testResult} protocol="smtp" host={testedHost} port={testedPort} successText={t("emailAddresses.default.testSuccess").replace("{host}", testedHost)} failedText={t("emailAddresses.reply.testFailed")} />
        )}
      </div>
      {source === "own" && !testResult && !ownSaved && <p className="text-exs text-muted">{t("emailSender.testRequired")}</p>}

      {sender && (
        <div className="border-t border-border-card mt-6 pt-4">
          <p className="text-sm font-body-semibold text-red-600 dark:text-red-400">{t("emailAddresses.default.stopTitle")}</p>
          <p className="text-xs text-muted mt-1 mb-3">{t(installationSends ? "emailAddresses.default.stopText" : "emailAddresses.default.stopTextNoService")}</p>
          {!confirmStop ? (
            <Button size="xs" type="button" color="danger" onClick={() => { setStopError(null); setConfirmStop(true); }}>
              {t(installationSends ? "emailAddresses.default.stopButton" : "emailAddresses.default.stopButtonNoService")}
            </Button>
          ) : (
            <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-3 text-xs text-body">
              <p className="font-body-semibold break-all">{t("emailAddresses.default.stopConfirm").replace("{host}", savedView.kind === "own" ? savedView.mailbox ?? savedView.host : sender.smtpHost)}</p>
              <div className="flex gap-2 mt-3">
                <Button size="xs" type="button" color="danger" loading={stopping} onClick={handleStop}>{t("emailAddresses.default.stopYes")}</Button>
                <Button size="xs" type="button" color="light" onClick={() => setConfirmStop(false)}>{t("emailAddresses.default.stopKeep")}</Button>
              </div>
            </div>
          )}
          {stopError && <p role="alert" className="text-xs text-red-500 mt-2">{stopError}</p>}
        </div>
      )}

      <div className="flex gap-2 justify-end mt-6">
        <Button size="sm" type="button" color="light" onClick={onCancel}>{t("common.cancel")}</Button>
        <Button size="sm" type="submit" loading={saving} disabled={!canSave}>{t(isEdit ? "emailAddresses.save" : source === "mailbox" ? "emailAddresses.default.saveMailbox" : "emailAddresses.default.saveNew")}</Button>
      </div>
    </form>
  );
}
