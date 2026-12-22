import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import LoadError from "@modules/app/modules/ui/components/LoadError/LoadError";
import useConfig from "@modules/app/hooks/useConfig";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { mailErrorText } from "@modules/workspace/domain/mail-error-text";
import { DEFAULT_IMAP_FOLDER, customersLine, defaultSenderTone, defaultSenderView, isWorkspaceSenderMailbox, mailboxesUsingDefaultSender, noticeList, outboundSendsNothing, pollEvery, readFromLine, receiveState, replyState, sendsWithReceivingAccount, sentCopyFailedLine, shortError, usedByKey } from "@modules/workspace/domain/email-addresses";
import { MailboxDto, deleteMailbox, listMailboxes, pauseMailbox, resumeMailbox, pollMailboxNow, importMailboxEmails } from "../../services/mailbox.service";
import { EmailSenderDto, getEmailSender } from "../../services/email-sender.service";
import { sendModeOf } from "@modules/workspace/domain/mailbox-sending";
import MailboxEditSheet, { MailboxTab } from "./MailboxEditSheet";
import MailboxAddFlow from "./MailboxAddFlow";
import DefaultSenderSheet from "./DefaultSenderSheet";
import MailboxResumeDialog from "./MailboxResumeDialog";
import type { ResumeRequest } from "@modules/workspace/domain/mailbox-read-from";

type OpenSheet = { kind: "edit"; id: string; tab: MailboxTab } | { kind: "add" } | { kind: "default" };

interface Props {
  slug: string;
  /** A link (the invite sheet's) can land here with the workspace sender open */
  initialSheet?: "default-sender";
  /** The sheet the link opened was closed: the link's ?sheet= has to go, or a reload opens it again */
  onInitialSheetClosed?: () => void;
}

/** A failure line with the tab where it is fixed, or nothing. */
const withFix = <T extends object>(line: T | null, fix: string) => (line ? { ...line, fix } : null);

const SENDER_TONE_CLASS = {
  ok: "border-border-card bg-surface-active",
  neutral: "border-border-card bg-surface",
  warning: "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40",
} as const;

const errorText = (err: unknown, fallback: string) => (err as { message?: string })?.message || fallback;

/**
 * Channels → Email: each mailbox with its inbound (what it reads) and outbound (how it replies), and
 * the workspace sender (tickets of the portal, dashboard and API, and mailboxes replying through it).
 */
export default function EmailAddressesSettings({ slug, initialSheet, onInitialSheetClosed }: Props) {
  const { t } = useTranslation();
  const fmt = useFormatDate();
  const { emailConfigured, systemEmailFrom } = useConfig();
  const [mailboxes, setMailboxes] = useState<MailboxDto[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // undefined while loading: the Reply tab does not call the workspace server missing before it knows
  const [sender, setSender] = useState<EmailSenderDto | null | undefined>(undefined);
  // The last read of the workspace sender failed; a sender read before stays on screen meanwhile
  const [senderFailed, setSenderFailed] = useState(false);
  const [sheet, setSheet] = useState<OpenSheet | null>(initialSheet === "default-sender" ? { kind: "default" } : null);
  const [pendingSheet, setPendingSheet] = useState<OpenSheet | null | false>(false);
  // The address the "⋯" menu asked to delete, waiting for its confirmation
  const [toDelete, setToDelete] = useState<MailboxDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  // The paused mailbox whose "Resume reading…" asks from when to read
  const [toResume, setToResume] = useState<MailboxDto | null>(null);
  const [resuming, setResuming] = useState(false);
  const isDirtyRef = useRef(false);

  const initialSheetOpen = useRef(!!initialSheet);
  useEffect(() => {
    if (!initialSheetOpen.current || sheet?.kind === "default") return;
    initialSheetOpen.current = false;
    onInitialSheetClosed?.();
  }, [sheet]);

  const refresh = () => listMailboxes(slug).then((list) => { setMailboxes(list); setLoadFailed(false); });

  useEffect(() => {
    refresh().catch(() => setLoadFailed(true));
    // Sync times and errors move on their own: keep the cards current while the page is open
    const timer = setInterval(() => { refresh().catch(() => {}); }, 5000);
    return () => clearInterval(timer);
  }, [slug]);

  const loadSender = () => getEmailSender(slug)
    .then((s) => { setSender(s); setSenderFailed(false); })
    // Not "no sender": the card and its sheet say it could not be read instead of offering to set one up
    .catch(() => setSenderFailed(true));

  useEffect(() => {
    loadSender();
  }, [slug]);

  // Back on this tab, show at once what changed meanwhile (in another tab, or by someone else): the
  // workspace sender is not polled, and the cards would otherwise wait for their next refresh
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState !== "visible") return;
      refresh().catch(() => {});
      loadSender();
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, [slug]);

  /** Opens another sheet (or closes it), asking first when the open one has unsaved changes. */
  const switchSheet = (next: OpenSheet | null) => {
    if (sheet && isDirtyRef.current) {
      setPendingSheet(next);
      return;
    }
    isDirtyRef.current = false;
    setSheet(next);
  };

  // One answer to "who sends as the default sender" for the row, the cards and the Reply tab
  const senderView = defaultSenderView(sender, { emailConfigured, systemEmailFrom });
  const hasDefaultSender = senderView.kind === "own";
  const defaultFrom = senderView.kind === "own"
    ? senderView.from
    : senderView.kind === "installation" && senderView.from
      ? t("emailAddresses.installationAddress").replace("{address}", senderView.from)
      : t("emailAddresses.installationService");
  const imapMailboxes = mailboxes ?? [];
  const editing = sheet?.kind === "edit" ? imapMailboxes.find((m) => m.id === sheet.id) : undefined;

  const runAction = async (action: () => Promise<unknown>, done?: string) => {
    try {
      await action();
      if (done) toast.success(done);
      await refresh();
    } catch (err) {
      if (!(err as { handled?: boolean })?.handled) toast.error(t("emailAddresses.actionFailed").replace("{error}", errorText(err, t("emailAddresses.noAnswer"))));
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteMailbox(slug, toDelete.id);
      toast.success(t("emailAddresses.delete.done"));
      setToDelete(null);
      // The workspace sender may have sent as it: it now has a copy of its server
      loadSender();
      await refresh();
    } catch (err) {
      if (!(err as { handled?: boolean })?.handled) toast.error(t("emailAddresses.delete.failed").replace("{error}", errorText(err, t("emailAddresses.noAnswer"))));
    } finally {
      setDeleting(false);
    }
  };

  const confirmResume = async (request: ResumeRequest) => {
    if (!toResume) return;
    const address = toResume.address;
    setResuming(true);
    try {
      await resumeMailbox(slug, toResume.id, request);
      toast.success(t("emailAddresses.resume.done").replace("{address}", address));
      setToResume(null);
      await refresh();
    } catch (err) {
      if (!(err as { handled?: boolean })?.handled) toast.error(t("emailAddresses.actionFailed").replace("{error}", errorText(err, t("emailAddresses.noAnswer"))));
    } finally {
      setResuming(false);
    }
  };

  const notifyCreatedPaused = (created: MailboxDto) => {
    // Created paused on purpose: say so, or it reads as a mailbox that silently fails to fetch mail.
    // Resuming here keeps the moment chosen when adding it
    const toastId = toast.info(
      <div>
        <p>{t("mailbox.createdPaused").replace("{address}", created.address)}</p>
        <button
          type="button"
          className="mt-2 text-xs font-body-semibold text-primary hover:underline cursor-pointer"
          onClick={() => { toast.dismiss(toastId); runAction(() => resumeMailbox(slug, created.id), t("mailbox.activated").replace("{address}", created.address)); }}
        >
          {t("mailbox.activateNow")}
        </button>
      </div>,
      { autoClose: 20000, closeOnClick: false },
    );
  };

  const everyText = (seconds?: number | null) => {
    const every = pollEvery(seconds);
    return t(every.unit === "seconds" ? "emailAddresses.every.seconds" : "emailAddresses.every.minutes").replace("{n}", String(every.n));
  };

  /** A card line: its headline, and for a failure the server's own words small under it and where it is fixed. */
  type CardLine = { error: boolean; muted?: boolean; text: string; detail?: string | null; fix?: string };

  const receiveLine = (m: MailboxDto): CardLine => {
    switch (receiveState(m)) {
      case "paused": return { error: false, muted: true, text: t("emailAddresses.rx.paused") };
      case "error": {
        // Plain words first ("Cannot reach the IMAP server (…)"); the raw error, when explained, goes small below
        const plain = mailErrorText(m.lastError ?? "", "imap", t);
        return { error: true, muted: false, text: t("emailAddresses.rx.error").replace("{error}", shortError(plain.text)), detail: plain.detail && shortError(plain.detail), fix: t("emailAddresses.fix.inbound") };
      }
      case "checking": return { error: false, muted: false, text: t("emailAddresses.rx.checking").replace("{every}", everyText(m.pollInterval)).replace("{date}", fmt(m.lastSyncAt!)) };
      default: return { error: false, muted: false, text: t("emailAddresses.rx.waiting").replace("{every}", everyText(m.pollInterval)) };
    }
  };

  const replyLines = (m: MailboxDto): CardLine & { sub: string } => {
    const lines = serverLines(m);
    // Every customer email off: that is the headline, in grey, whatever the server; how it is set up goes under it.
    // Its connection is not needed then, so a failure or a missing server is never said as something to fix
    if (!outboundSendsNothing(m)) return lines;
    return { error: false, muted: true, text: t("emailAddresses.tx.sendsNothing"), sub: setupLine(m) };
  };

  /** How the outbound is set up, without judging it: for a mailbox that sends nothing. */
  const setupLine = (m: MailboxDto) => {
    const mode = sendModeOf(m.sendMode);
    if (mode === "own-smtp") return sendsWithReceivingAccount(m) ? t("emailAddresses.tx.ownSame") : t("emailAddresses.tx.ownOther").replace("{host}", m.smtpHost ?? "");
    return t("emailAddresses.tx.throughDefaultSender");
  };

  const serverLines = (m: MailboxDto): CardLine & { sub: string } => {
    switch (replyState(m, hasDefaultSender)) {
      case "failed": {
        const plain = mailErrorText(m.lastSendError ?? "", "smtp", t);
        return {
          error: true,
          text: t("emailAddresses.tx.failed").replace("{date}", m.lastSendErrorAt ? fmt(m.lastSendErrorAt) : ""),
          sub: shortError(plain.text),
          detail: plain.detail && shortError(plain.detail),
          fix: t("emailAddresses.fix.outbound"),
        };
      }
      case "noDefaultSender": return { error: true, text: t("emailAddresses.tx.cannotSend"), sub: t("emailAddresses.tx.noDefaultSender"), fix: t("emailAddresses.fix.outbound") };
      case "noOwnServer": return { error: true, text: t("emailAddresses.tx.cannotSend"), sub: t("emailAddresses.tx.noOwnServer"), fix: t("emailAddresses.fix.outbound") };
      case "ownServer": return {
        error: false,
        text: t("emailAddresses.tx.from").replace("{address}", m.fromAddress || m.address),
        sub: sendsWithReceivingAccount(m) ? t("emailAddresses.tx.ownSame") : t("emailAddresses.tx.ownOther").replace("{host}", m.smtpHost ?? ""),
      };
      default: return { error: false, text: t("emailAddresses.tx.defaultSender"), sub: t("emailAddresses.tx.customersSee").replace("{from}", defaultFrom) };
    }
  };

  const dot = (tone: "ok" | "error" | "off" | "warning") => (
    <span className={`w-2 h-2 rounded-full shrink-0 ${tone === "error" ? "bg-red-500" : tone === "warning" ? "bg-amber-500" : tone === "off" ? "bg-gray-400" : "bg-green-500"}`} />
  );

  /** The card lines about customer emails and the moment it reads from, when they say something. */
  const customersText = (m: MailboxDto) => {
    const line = customersLine(m);
    // Sending nothing is the Outbound half's headline, not a line under it
    if (!line || line.kind === "nothing") return null;
    return t("emailAddresses.card.customersWithout").replace("{list}", noticeList(line.kinds, t));
  };
  const readFromText = (m: MailboxDto) => {
    const from = readFromLine(m);
    return from ? t("emailAddresses.card.readFrom").replace("{date}", fmt(from)) : null;
  };

  /**
   * One half of a mailbox card: it opens the tab where what it says is changed. An extra line that lives
   * on another tab (customer emails, on Triggers) is its own button to that tab.
   */
  const half = (
    m: MailboxDto,
    tab: MailboxTab,
    label: string,
    line: CardLine,
    sub: string,
    notice?: { text: string; detail: string | null; fix?: string } | null,
    extra: { text: string | null; tab?: MailboxTab }[] = [],
  ) => {
    const own = extra.filter((e) => e.text && (!e.tab || e.tab === tab));
    const elsewhere = extra.filter((e) => e.text && e.tab && e.tab !== tab);
    return (
      // Both halves fill the row and start at the top: a button centres its content, which put the shorter half's lines lower
      <div className="self-stretch h-full flex flex-col min-w-0">
        <button
          type="button"
          onClick={() => switchSheet({ kind: "edit", id: m.id, tab })}
          className={`${elsewhere.length ? "" : "flex-1 "}flex flex-col justify-start text-left px-3 pt-2.5 ${elsewhere.length ? "pb-1" : "pb-2.5"} min-w-0 hover:bg-surface-hover transition-colors cursor-pointer`}
        >
          <span className="block text-exs uppercase tracking-wide text-muted mb-1">{label}</span>
          <span className={`flex items-center gap-1.5 text-xs ${line.error ? "text-red-600 dark:text-red-400 font-body-medium" : "text-body"}`}>
            {dot(line.error ? "error" : line.muted ? "off" : "ok")}
            <span className="min-w-0 break-words">{line.text}</span>
          </span>
          <span className="block text-exs text-muted mt-0.5 break-words">{sub}</span>
          {line.detail && <span className="block text-exs text-muted mt-0.5 break-words">{t("connectionError.detail")}: {line.detail}</span>}
          {own.map((e) => <span key={e.text} className="block text-exs text-muted mt-0.5 break-words">{e.text}</span>)}
          {notice && (
            <span className="block text-exs text-amber-700 dark:text-amber-300 mt-1 break-words">
              {notice.text}
              {notice.detail && <span className="block text-muted mt-0.5">{t("connectionError.detail")}: {notice.detail}</span>}
            </span>
          )}
          {/* The whole half opens the tab where it is fixed: this says which one */}
          {(line.fix ?? notice?.fix) && <span className="block text-exs text-primary font-body-medium mt-1">{line.fix ?? notice?.fix}</span>}
        </button>
        {elsewhere.map((e, i) => (
          <button
            key={e.text}
            type="button"
            onClick={() => switchSheet({ kind: "edit", id: m.id, tab: e.tab! })}
            className={`${i === elsewhere.length - 1 ? "flex-1 pb-2.5 " : "pb-1 "}flex flex-col justify-start text-left px-3 pt-0.5 min-w-0 text-exs text-muted break-words hover:bg-surface-hover transition-colors cursor-pointer`}
          >
            {e.text}
          </button>
        ))}
      </div>
    );
  };

  if (mailboxes === null) {
    return loadFailed ? <p role="alert" className="text-xs text-red-500">{t("emailAddresses.loadFailed")}</p> : null;
  }

  const empty = imapMailboxes.length === 0 && sender === null;
  // Never read: nothing to show of it, only that it failed
  const senderUnknown = sender === undefined && senderFailed;
  // The workspace sender is set up once it has a server of its own; its one way in is its card
  const senderButtonText = sender ? t("emailAddresses.default.edit") : t("emailAddresses.default.setUp");
  const senderUsers = mailboxesUsingDefaultSender(imapMailboxes);

  return (
    <div>
      {/* On a narrow screen the intro takes the row and the button wraps under it */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
        <p className="text-xs text-muted min-w-0">{t("emailAddresses.intro")}</p>
        {!empty && (
          <div data-setting="connect-mailbox" className="flex flex-wrap gap-2 sm:justify-end sm:shrink-0">
            <Button size="xs" onClick={() => switchSheet({ kind: "add" })}>{t("emailAddresses.add")}</Button>
          </div>
        )}
      </div>

      {empty ? (
        <div className="rounded-lg border border-dashed border-border-card px-4 py-8 text-center">
          <svg className="mx-auto text-muted" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" />
          </svg>
          <h3 className="text-sm font-body-semibold text-heading mt-3">{t("emailAddresses.empty.title")}</h3>
          {/* One clear first step; the default sender is a side note, it is not needed to start */}
          <p className="text-xs text-muted mt-2 max-w-md mx-auto">{t("emailAddresses.empty.lead")}</p>
          <div data-setting="connect-mailbox" className="mt-5 flex justify-center">
            <Button size="sm" onClick={() => switchSheet({ kind: "add" })}>{t("emailAddresses.empty.addFirst")}</Button>
          </div>
          <p data-setting="workspace-sender" className="text-exs text-muted mt-6 pt-4 border-t border-border-card max-w-md mx-auto">
            {t("emailAddresses.empty.defaultNote")}{" "}
            <button type="button" onClick={() => switchSheet({ kind: "default" })} className="text-primary underline underline-offset-2 hover:text-primary-700 cursor-pointer">
              {t("emailAddresses.empty.setUpDefault")}
            </button>
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {imapMailboxes.map((m) => {
            const rx = receiveLine(m);
            const tx = replyLines(m);
            return (
              <article key={m.id} data-setting="mailboxes" className="rounded-lg border border-border-card bg-surface overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border-card">
                  <div className="min-w-0">
                    {m.fromName && <p className="text-xs font-body-semibold text-heading break-all">{m.fromName}</p>}
                    <p className={`break-all ${m.fromName ? "text-exs text-muted" : "text-xs font-body-semibold text-heading"}`}>{m.address}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Opens on the review; each half of the card opens the part it describes */}
                    <Button size="xs" color="light" onClick={() => switchSheet({ kind: "edit", id: m.id, tab: "summary" })}>{t("common.edit")}</Button>
                    <ActionMenu label={t("common.moreActions")}
                      items={[
                        m.isActive
                          ? { label: t("emailAddresses.pauseReading"), onClick: () => runAction(() => pauseMailbox(slug, m.id)) }
                          : { label: t("emailAddresses.resumeReading"), onClick: () => setToResume(m) },
                        ...(m.isActive ? [
                          {
                            label: t("mailbox.pollNow"),
                            onClick: () => runAction(async () => {
                              const r = await pollMailboxNow(slug, m.id);
                              toast.success(t("mailbox.importDone").replace("{processed}", String(r.processed)).replace("{rejected}", String(r.rejected)).replace("{total}", String(r.total)));
                            }),
                          },
                          {
                            label: t("mailbox.import"),
                            onClick: () => {
                              toast.info(t("mailbox.importStarted"));
                              runAction(async () => {
                                const r = await importMailboxEmails(slug, m.id);
                                toast.success(t("mailbox.importDone").replace("{processed}", String(r.processed)).replace("{rejected}", String(r.rejected)).replace("{total}", String(r.total)));
                              });
                            },
                          },
                        ] : []),
                        { label: t("emailAddresses.delete.title"), danger: true, onClick: () => setToDelete(m) },
                      ]}
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border-card">
                  {half(m, "inbound", t("emailAddresses.receive"), rx,
                    t(m.addressMode === "aliases" ? "emailAddresses.rx.mode.aliases" : "emailAddresses.rx.mode.address"),
                    // Until it is saved again, say that it no longer takes every email of its mailbox
                    m.catchAllRemoved ? { text: t("emailAddresses.catchAllRemoved"), detail: null } : undefined,
                    // The folder it reads, said in every state: a paused mailbox resumes from it
                    [{ text: t("emailAddresses.card.folder").replace("{folder}", m.imapFolder?.trim() || DEFAULT_IMAP_FOLDER), tab: "inbound" }, { text: readFromText(m), tab: "inbound" }])}
                  {/* Sending nothing is turned on and off on Outbound, so the half always opens it */}
                  {half(m, "outbound", t("emailAddresses.reply"), tx, tx.sub, withFix(sentCopyFailedLine(m, t), t("emailAddresses.fix.outbound")), [{ text: customersText(m), tab: "triggers" }])}
                </div>
              </article>
            );
          })}

          {/* Green only while it sends through its own server; amber while nothing is sent at all */}
          {senderUnknown ? (
            <LoadError message={t("emailAddresses.default.loadFailed")} onRetry={loadSender} />
          ) : (
          <div data-setting="workspace-sender" className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-lg border ${SENDER_TONE_CLASS[defaultSenderTone(senderView)]}`}>
            <div className="min-w-0">
              <span className="block text-exs uppercase tracking-wide text-muted">{t("emailAddresses.default.label")}</span>
              <p className="text-exs text-muted mb-1.5">{t("emailAddresses.default.description")}</p>
              {senderView.kind === "own" ? (
                <>
                  {senderView.mailbox ? (
                    // One of the mailboxes: said instead of the server, which is that mailbox's
                    <p className="text-xs font-body-medium text-body break-all">
                      {senderView.from}
                      <span className="text-muted font-body"> · {t("emailAddresses.default.viaMailbox").replace("{address}", senderView.mailbox)}</span>
                    </p>
                  ) : (
                    <>
                      <p className="text-xs font-body-medium text-body break-all">{senderView.from}</p>
                      <p className="text-exs text-muted">{t("emailAddresses.default.through").replace("{host}", senderView.host)}</p>
                    </>
                  )}
                </>
              ) : (
                <>
                  <p className={`flex items-center gap-1.5 text-xs ${senderView.kind === "none" ? "text-amber-800 dark:text-amber-300 font-body-medium" : "text-body"}`}>
                    {/* One tone for the whole box: amber, the same as its border */}
                    {dot(senderView.kind === "installation" ? "off" : "warning")}
                    {t(senderView.kind === "installation" ? "emailAddresses.default.installation" : "emailAddresses.default.noService")}
                  </p>
                  {senderView.kind === "installation" && senderView.from && <p className="text-exs text-body break-all">{senderView.from}</p>}
                  <p className="text-exs text-muted">{t(senderView.kind === "installation" ? "emailAddresses.default.installationSub" : "emailAddresses.default.noServiceSub")}</p>
                </>
              )}
              {imapMailboxes.length > 0 && (
                <p className="text-exs text-muted mt-1">{t(usedByKey(senderUsers)).replace("{n}", String(senderUsers))}</p>
              )}
            </div>
            <Button size="xs" color="light" onClick={() => switchSheet({ kind: "default" })}>
              {senderButtonText}
            </Button>
          </div>
          )}
        </div>
      )}

      {sheet && (
        // The mailbox forms bring their own sticky header with the close button (MailboxSheetHeader)
        <Sheet closeLabel={t("common.close")} hideClose={sheet.kind === "add" || (sheet.kind === "edit" && !!editing)} onClose={() => switchSheet(null)}>
          {sheet.kind === "edit" && editing && (
            <MailboxEditSheet
              key={editing.id}
              slug={slug}
              mailbox={editing}
              otherMailboxes={imapMailboxes.filter((m) => m.id !== editing.id)}
              initialTab={sheet.tab}
              defaultSenderView={senderView}
              isWorkspaceSender={isWorkspaceSenderMailbox(sender, editing.id)}
              onSaved={() => { isDirtyRef.current = false; setSheet(null); loadSender(); refresh().catch(() => {}); }}
              onDeleted={() => { isDirtyRef.current = false; setSheet(null); loadSender(); refresh().catch(() => {}); }}
              onCancel={() => switchSheet(null)}
              onOpenDefaultSender={() => switchSheet({ kind: "default" })}
              onDirtyChange={(d) => { isDirtyRef.current = d; }}
            />
          )}
          {sheet.kind === "add" && (
            <MailboxAddFlow
              slug={slug}
              otherMailboxes={imapMailboxes}
              defaultSenderView={senderView}
              onAdded={(created) => {
                isDirtyRef.current = false;
                setSheet(null);
                refresh().catch(() => {});
                if (created.isActive) toast.success(t("emailAddresses.added"));
                else notifyCreatedPaused(created);
              }}
              onCancel={() => switchSheet(null)}
              onOpenDefaultSender={() => switchSheet({ kind: "default" })}
              onDirtyChange={(d) => { isDirtyRef.current = d; }}
            />
          )}
          {sheet.kind === "default" && (senderUnknown ? (
            <LoadError message={t("emailAddresses.default.loadFailed")} onRetry={loadSender} />
          ) : sender !== undefined && (
            <DefaultSenderSheet
              slug={slug}
              sender={sender}
              mailboxes={imapMailboxes}
              installationSends={!!emailConfigured}
              onSaved={(updated) => { isDirtyRef.current = false; setSender(updated); setSheet(null); }}
              onCancel={() => switchSheet(null)}
              onDirtyChange={(d) => { isDirtyRef.current = d; }}
            />
          ))}
        </Sheet>
      )}

      {toDelete && (
        <ConfirmModal
          title={t("emailAddresses.delete.confirmTitle").replace("{address}", toDelete.address)}
          message={[
            t("emailAddresses.delete.consequence"),
            t("emailAddresses.delete.confirmText"),
            // Deleting it does not stop the workspace's emails: the sender keeps a copy of its server
            ...(isWorkspaceSenderMailbox(sender, toDelete.id) ? [t("emailAddresses.delete.isWorkspaceSender")] : []),
          ].join(" ")}
          confirmLabel={t("emailAddresses.delete.title")}
          cancelLabel={t("emailAddresses.delete.keep")}
          danger
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => { if (!deleting) setToDelete(null); }}
        />
      )}

      {toResume && (
        <MailboxResumeDialog
          mailbox={toResume}
          busy={resuming}
          onResume={confirmResume}
          onCancel={() => { if (!resuming) setToResume(null); }}
        />
      )}

      {pendingSheet !== false && (
        <ConfirmModal
          title={t("discard.title")}
          message={t("discard.message")}
          confirmLabel={t("discard.confirm")}
          danger
          onConfirm={() => { isDirtyRef.current = false; setSheet(pendingSheet); setPendingSheet(false); }}
          onCancel={() => setPendingSheet(false)}
        />
      )}
    </div>
  );
}
