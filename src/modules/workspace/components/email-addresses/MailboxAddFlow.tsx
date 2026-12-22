import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import useMailboxDraft from "@modules/workspace/hooks/useMailboxDraft";
import { MailboxDto, createMailbox } from "../../services/mailbox.service";
import type { DefaultSenderView } from "@modules/workspace/domain/email-addresses";
import { errorCountByStep, firstError, nextStep, stepInfoKey, visibleSteps, type MailboxField, type MailboxStep } from "@modules/workspace/domain/mailbox-form-steps";
import MailboxInbound from "./MailboxInbound";
import MailboxOutbound from "./MailboxOutbound";
import MailboxCustomerEmails from "./MailboxCustomerEmails";
import MailboxStepTabs from "./MailboxStepTabs";
import MailboxSummary, { draftSummaryBlocks } from "./MailboxSummary";
import { focusMailboxField } from "./MailboxFieldError";
import MailboxSheetHeader from "./MailboxSheetHeader";

interface Props {
  slug: string;
  otherMailboxes: MailboxDto[];
  defaultSenderView: DefaultSenderView;
  /** The new mailbox, once created */
  onAdded: (created: MailboxDto) => void;
  onCancel: () => void;
  onOpenDefaultSender?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Connecting a mailbox in four steps, opened in any order: Inbound (the account and which emails
 * become tickets), Outbound (how it sends, or nothing), Triggers (which events email the customer)
 * and the review, where it is connected. "Continue" always moves on; what is missing is said on
 * submit, on each step's tab with its count, and the submit goes to the first field to fix.
 * Creating sends everything, the outbound included, in one request.
 */
export default function MailboxAddFlow({ slug, otherMailboxes, defaultSenderView, onAdded, onCancel, onOpenDefaultSender, onDirtyChange }: Props) {
  const { t } = useTranslation();
  const fmt = useFormatDate();
  const draft = useMailboxDraft(slug, null, otherMailboxes);
  const [step, setStep] = useState<MailboxStep>("inbound");
  const steps = visibleSteps("add");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  // What to focus once the step it is on is shown: the step's tab after "Continue", a field after a failed submit
  const [focusTarget, setFocusTarget] = useState<{ field: MailboxField | "tab"; n: number } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    onDirtyChange?.(draft.isDirty);
  }, [draft.isDirty]);

  useEffect(() => {
    if (!focusTarget) return;
    // The tab says which step this is and its place ("Step 2 of 4: Outbound"), so nothing above the panel repeats it
    if (focusTarget.field === "tab") document.getElementById(`mailbox-add-tab-${step}`)?.focus();
    else focusMailboxField(formRef.current, focusTarget.field);
  }, [focusTarget]);

  const errors = submitted ? draft.formErrors : [];
  const counts = errorCountByStep(errors);

  const handleAdd = async () => {
    setSaving(true);
    let created: MailboxDto;
    try {
      // One request with its outbound: it never reads (and answers) with the outbound still to be saved
      created = await createMailbox(slug, draft.createRequest());
    } catch (err) {
      setSaving(false);
      // Already explained to the person by the app's error handling: no second message
      if ((err as { handled?: boolean })?.handled) return;
      toast.error(t("emailAddresses.addFailed").replace("{error}", (err as { message?: string }).message || t("emailAddresses.noAnswer")));
      return;
    }
    setSaving(false);
    onAdded(created);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const first = firstError(draft.formErrors);
    if (first) {
      setStep(first.step);
      setFocusTarget({ field: first.field, n: Date.now() });
      return;
    }
    handleAdd();
  };

  const goOn = () => {
    const next = nextStep(step, steps);
    if (!next) return;
    setStep(next);
    setFocusTarget({ field: "tab", n: Date.now() });
  };

  const isLast = nextStep(step, steps) === null;
  // Built only while it is shown: it reads the clock for the moments it names
  const summary = step === "summary" ? draftSummaryBlocks(draft, defaultSenderView, t, fmt) : null;

  const openStep = (s: MailboxStep) => {
    setStep(s);
    setFocusTarget({ field: "tab", n: Date.now() });
  };

  // Each step opens with its one-line explanation, the same text as its tab's tooltip, always visible.
  // No "Step n of 4" title: the numbered tabs already show it, and name it for screen readers
  const panel = (s: MailboxStep, children: React.ReactNode) => (
    <div role="tabpanel" id={`mailbox-add-panel-${s}`} aria-labelledby={`mailbox-add-tab-${s}`} hidden={step !== s}>
      <p className="text-xs text-muted mb-3">{t(stepInfoKey(s))}</p>
      {children}
    </div>
  );

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
      <MailboxSheetHeader onClose={onCancel}>
        <h2 className="text-lg font-body-bold text-heading">{t("emailAddresses.add")}</h2>
      </MailboxSheetHeader>
      <MailboxStepTabs idPrefix="mailbox-add" label={t("emailAddresses.add")} current={step} steps={steps} counts={counts} numbered onChange={setStep} />

      {/* Every step stays mounted, so what was typed on one is kept while looking at another */}
      {panel("inbound", <MailboxInbound draft={draft} otherMailboxes={otherMailboxes} errors={errors} />)}
      {panel("outbound", <MailboxOutbound slug={slug} draft={draft} defaultSenderView={defaultSenderView} onOpenDefaultSender={onOpenDefaultSender} adding errors={errors} />)}
      {panel("triggers", <MailboxCustomerEmails muted={draft.customerMuted} rememberedMuted={draft.rememberedMuted} onChange={draft.setCustomerMuted} onOpenOutbound={() => openStep("outbound")} />)}
      {panel("summary", summary && <MailboxSummary blocks={summary} sendsNothing={draft.sendsNothing} onChange={openStep} />)}

      {errors.length > 0 && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 mt-4">{t("emailAddresses.formErrors")}</p>
      )}

      <div className="flex flex-wrap gap-2 justify-end mt-4">
        <Button size="sm" type="button" color="light" onClick={onCancel}>{t("common.cancel")}</Button>
        {isLast
          ? <Button size="sm" type="submit" loading={saving}>{t("emailAddresses.addSubmit")}</Button>
          : <Button size="sm" type="button" onClick={goOn}>{t("emailAddresses.continue")}</Button>}
      </div>
    </form>
  );
}
