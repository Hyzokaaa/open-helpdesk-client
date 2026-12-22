import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import useMailboxDraft from "@modules/workspace/hooks/useMailboxDraft";
import { MailboxDto, deleteMailbox, updateMailbox } from "../../services/mailbox.service";
import { offersApplyToOpenTickets, type DefaultSenderView } from "@modules/workspace/domain/email-addresses";
import { errorCountByStep, firstError, stepInfoKey, unsavedSteps, visibleSteps, type MailboxField, type MailboxStep } from "@modules/workspace/domain/mailbox-form-steps";
import MailboxInbound from "./MailboxInbound";
import MailboxOutbound from "./MailboxOutbound";
import MailboxCustomerEmails from "./MailboxCustomerEmails";
import MailboxOwnTemplates from "../email-templates/MailboxOwnTemplates";
import MailboxStepTabs from "./MailboxStepTabs";
import MailboxSummary, { draftSummaryBlocks } from "./MailboxSummary";
import { focusMailboxField } from "./MailboxFieldError";
import MailboxSheetHeader from "./MailboxSheetHeader";

/** The same parts as adding a mailbox, as tabs. */
export type MailboxTab = MailboxStep;

interface Props {
  slug: string;
  mailbox: MailboxDto;
  otherMailboxes: MailboxDto[];
  /** The tab it opens on: the review, unless a link asked for another (a half of the card) */
  initialTab?: MailboxTab;
  defaultSenderView: DefaultSenderView;
  /** It is the mailbox the workspace sender sends as: deleting it leaves the sender a copy of its server */
  isWorkspaceSender?: boolean;
  onSaved: () => void;
  onDeleted: () => void;
  onCancel: () => void;
  onOpenDefaultSender?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * One mailbox, titled by its address, with the same parts as adding one, on tabs: the review
 * first (where it opens), then Inbound, Outbound and Triggers. Save works from any of them; the edits not
 * saved yet are said next to it, and each tab holding some has a dot.
 */
export default function MailboxEditSheet({ slug, mailbox, otherMailboxes, initialTab = "summary", defaultSenderView, isWorkspaceSender = false, onSaved, onDeleted, onCancel, onOpenDefaultSender, onDirtyChange }: Props) {
  const { t } = useTranslation();
  const fmt = useFormatDate();
  const draft = useMailboxDraft(slug, mailbox, otherMailboxes);
  const [tab, setTab] = useState<MailboxTab>(initialTab);
  const tabs = visibleSteps("edit");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Off by default: a change of customer emails is for new tickets unless asked to touch the open ones
  const [applyToOpen, setApplyToOpen] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const confirmDeleteButton = useRef<HTMLButtonElement>(null);
  const confirmToggled = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ field: MailboxField; n: number } | null>(null);
  useEffect(() => {
    if (focusTarget) focusMailboxField(formRef.current, focusTarget.field);
  }, [focusTarget]);
  const [focusTab, setFocusTab] = useState<{ tab: MailboxTab; n: number } | null>(null);
  useEffect(() => {
    if (focusTab) document.getElementById(`mailbox-tab-${focusTab.tab}`)?.focus();
  }, [focusTab]);

  // The button pressed disappears when the confirm opens or closes: the focus goes to what replaced it, not to the page
  useEffect(() => {
    if (!confirmToggled.current) return;
    (confirmDelete ? confirmDeleteButton : deleteButton).current?.focus();
  }, [confirmDelete]);
  const toggleConfirmDelete = (open: boolean) => {
    confirmToggled.current = true;
    if (open) setDeleteError(null);
    setConfirmDelete(open);
  };

  useEffect(() => {
    onDirtyChange?.(draft.isDirty);
  }, [draft.isDirty]);

  // An existing mailbox saves without testing again; what is missing is said on submit, on each tab
  const errors = submitted ? draft.formErrors : [];
  const counts = errorCountByStep(errors);
  const unsaved = unsavedSteps(draft.dirtySteps);
  // A mailbox moved off catch-all can be saved as it is, to confirm how it accepts emails now
  const canSave = draft.isDirty || !!draft.mailbox?.catchAllRemoved;
  // Built only while it is shown: it reads the clock for the moments it names
  const summary = tab === "summary" ? draftSummaryBlocks(draft, defaultSenderView, t, fmt) : null;
  // Offered only when customer emails changed and there are open tickets to give them to
  const openTickets = mailbox.openTicketCount ?? 0;
  const offerApplyToOpen = offersApplyToOpenTickets(draft.customerNoticesChanged, openTickets);

  // "Change" on a summary block: its tab, with the focus on the tab so the keyboard carries on from there
  const openTab = (next: MailboxTab) => {
    setTab(next);
    setFocusTab({ tab: next, n: Date.now() });
  };

  // Each tab opens with its one-line explanation, the same text as its tab's tooltip, always visible
  const panel = (s: MailboxStep, children: React.ReactNode) => (
    <div role="tabpanel" id={`mailbox-panel-${s}`} aria-labelledby={`mailbox-tab-${s}`} hidden={tab !== s}>
      <p className="text-xs text-muted mb-3">{t(stepInfoKey(s, true))}</p>
      {children}
    </div>
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSubmitted(true);
    const first = firstError(draft.formErrors);
    if (first) {
      setTab(first.step);
      setFocusTarget({ field: first.field, n: Date.now() });
      return;
    }
    setSaving(true);
    try {
      const apply = offerApplyToOpen && applyToOpen;
      const saved = await updateMailbox(slug, mailbox.id, draft.updateRequest({ applyToOpenTickets: apply }));
      toast.success(t("mailbox.updated"));
      if (apply && typeof saved?.ticketsChanged === "number") {
        const n = saved.ticketsChanged;
        toast.success(n === 1 ? t("emailAddresses.applyOpen.doneOne") : t("emailAddresses.applyOpen.doneMany").replace("{n}", String(n)));
      }
      onSaved();
    } catch (err) {
      // Already explained to the person by the app's error handling: no second message
      if ((err as { handled?: boolean })?.handled) return;
      // The server says what it refused (a password it needs, a port, an unknown way of sending);
      // the workspace sender's mailbox keeping its own server is said in the user's language
      const e = err as { code?: string; message?: string };
      const message = e.code === "mailbox-is-workspace-sender"
        ? t("emailAddresses.default.mailboxIsSenderError")
        : e.message || t("emailAddresses.noAnswer");
      toast.error(t("emailAddresses.saveFailed").replace("{error}", message));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteMailbox(slug, mailbox.id);
      toast.success(t("emailAddresses.delete.done"));
      onDeleted();
    } catch (err) {
      setDeleteError(t("emailAddresses.delete.failed").replace("{error}", (err as { message?: string }).message || t("emailAddresses.noAnswer")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSave} noValidate onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
      <MailboxSheetHeader onClose={onCancel}>
        {/* A long address wraps after its @ rather than in the middle of a word, and only breaks inside a part when one alone does not fit */}
        <h2 className="text-base sm:text-lg font-body-bold text-heading [overflow-wrap:anywhere]">
          {mailbox.address.includes("@") ? <>{mailbox.address.split("@")[0]}@<wbr />{mailbox.address.slice(mailbox.address.indexOf("@") + 1)}</> : mailbox.address}
        </h2>
        {mailbox.fromName && <p className="text-sm text-muted break-all">{mailbox.fromName}</p>}
      </MailboxSheetHeader>

      <div className="mt-2">
        <MailboxStepTabs idPrefix="mailbox" label={mailbox.address} current={tab} steps={tabs} counts={counts} unsaved={unsaved} editing onChange={setTab} />
      </div>

      {/* All stay mounted so a change on one tab is not lost when looking at another */}
      {/* The review: the mailbox as it will be once saved, the saved values with the edits not saved yet on top */}
      {panel("summary", summary && (
        <MailboxSummary blocks={summary} sendsNothing={draft.sendsNothing} onChange={openTab} />
      ))}
      {panel("inbound", (
        <>
          <MailboxInbound draft={draft} otherMailboxes={otherMailboxes} errors={errors} />

          <div className="border-t border-border-card mt-6 pt-4">
            <p className="text-sm font-body-semibold text-red-600 dark:text-red-400">{t("emailAddresses.delete.title")}</p>
            <p className="text-xs text-muted mt-1 mb-3">{t("emailAddresses.delete.consequence")}</p>
            {!confirmDelete ? (
              <Button ref={deleteButton} size="xs" type="button" color="danger" onClick={() => toggleConfirmDelete(true)}>{t("emailAddresses.delete.title")}</Button>
            ) : (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-3 text-xs text-body">
                <p className="font-body-semibold break-all">{t("emailAddresses.delete.confirmTitle").replace("{address}", mailbox.address)}</p>
                <p className="mt-1">{t("emailAddresses.delete.confirmText")}</p>
                {isWorkspaceSender && <p className="mt-1 font-body-medium">{t("emailAddresses.delete.isWorkspaceSender")}</p>}
                <div className="flex flex-wrap gap-2 mt-3">
                  <Button ref={confirmDeleteButton} size="xs" type="button" color="danger" loading={deleting} onClick={handleDelete}>{t("emailAddresses.delete.title")}</Button>
                  <Button size="xs" type="button" color="light" onClick={() => toggleConfirmDelete(false)}>{t("emailAddresses.delete.keep")}</Button>
                </div>
              </div>
            )}
            {deleteError && <p role="alert" className="text-xs text-red-600 dark:text-red-400 mt-2">{deleteError}</p>}
          </div>
        </>
      ))}
      {panel("outbound", <MailboxOutbound slug={slug} draft={draft} isWorkspaceSender={isWorkspaceSender} defaultSenderView={defaultSenderView} onOpenDefaultSender={onOpenDefaultSender} errors={errors} />)}
      {panel("triggers", (
        <>
          <MailboxCustomerEmails muted={draft.customerMuted} rememberedMuted={draft.rememberedMuted} onChange={draft.setCustomerMuted} onOpenOutbound={() => openTab("outbound")} />
          {/* Its own wording: saved at once, so leaving for the editor asks to save the form first */}
          <MailboxOwnTemplates
            slug={slug}
            mailboxId={mailbox.id}
            confirmLeave={(go) => (draft.isDirty ? toast.warning(t("emailTemplates.mailbox.saveFormFirst")) : go())}
          />
        </>
      ))}

      {errors.length > 0 && <p role="alert" className="text-xs text-red-600 dark:text-red-400 mt-4">{t("emailAddresses.formErrors")}</p>}

      <div className="mt-6 space-y-3">
        {/* Next to Save, from any tab: the open tickets only change when asked to */}
        {offerApplyToOpen && (
          <Checkbox
            checked={applyToOpen}
            onChange={setApplyToOpen}
            label={openTickets === 1 ? t("emailAddresses.applyOpen.one") : t("emailAddresses.applyOpen.many").replace("{n}", String(openTickets))}
            hint={t("emailAddresses.applyOpen.hint")}
          />
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Said from any tab, next to the button that saves them */}
          {/* A row of its own on a phone, so the buttons stay together on the right */}
          <span role="status" className={`${draft.isDirty ? "basis-full sm:basis-auto " : ""}mr-auto min-w-0`}>
            {draft.isDirty && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-xs font-body-medium text-amber-800 dark:text-amber-200">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                {t("emailAddresses.unsaved")}
              </span>
            )}
          </span>
          <Button size="sm" type="button" color="light" onClick={onCancel}>{t("common.cancel")}</Button>
          <Button size="sm" type="submit" loading={saving} disabled={!canSave}>{t("emailAddresses.save")}</Button>
        </div>
      </div>
    </form>
  );
}
