import { useRef } from "react";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import { tabForKey } from "@modules/shared/domain/tab-keys";
import { InfoTipBubble, useInfoTip } from "@modules/app/modules/ui/components/InfoTip/InfoTip";
import { MAILBOX_STEPS, stepInfoKey, stepLabelKey, stepNumber, type MailboxStep } from "@modules/workspace/domain/mailbox-form-steps";

interface Props {
  /** Prefix of the tab and panel ids: `${idPrefix}-tab-${step}` and `${idPrefix}-panel-${step}` */
  idPrefix: string;
  /** The name of the row of tabs, for screen readers */
  label: string;
  current: MailboxStep;
  /** The steps, in their order (see visibleSteps): adding ends on the review, editing starts on it */
  steps?: readonly MailboxStep[];
  /** Errors per step, marked in red on its tab once the form was submitted */
  counts: Record<MailboxStep, number>;
  /** Editing: the parts with edits not saved yet, marked with a dot */
  unsaved?: Record<MailboxStep, boolean>;
  /** Show the step's number (adding), or the name alone (editing) */
  numbered?: boolean;
  /** Editing: the review's tooltip says nothing changes until saved */
  editing?: boolean;
  onChange: (step: MailboxStep) => void;
}

/**
 * The parts of a mailbox shown as tabs (the ARIA tabs pattern): one tab stop, the arrows move
 * between them. On a narrow screen they are four equal columns, the number above the name, so the
 * row never wraps and leaves the last step alone on a second line.
 */
export default function MailboxStepTabs({ idPrefix, label, current, steps = MAILBOX_STEPS, counts, unsaved, numbered, editing, onChange }: Props) {
  const onKeyDown = (e: React.KeyboardEvent) => {
    const next = tabForKey(e.key, steps, current);
    if (!next) return;
    e.preventDefault();
    onChange(next);
    document.getElementById(`${idPrefix}-tab-${next}`)?.focus();
  };

  return (
    <div role="tablist" aria-label={label} className="grid grid-cols-4 sm:flex sm:items-end gap-x-1 border-b border-border-card mb-4">
      {steps.map((step) => (
        <StepTab
          key={step}
          idPrefix={idPrefix}
          step={step}
          n={numbered ? stepNumber(step, steps) : null}
          total={steps.length}
          selected={step === current}
          count={counts[step]}
          dirty={!!unsaved?.[step]}
          editing={!!editing}
          onKeyDown={onKeyDown}
          onSelect={() => onChange(step)}
        />
      ))}
    </div>
  );
}

interface StepTabProps {
  idPrefix: string;
  step: MailboxStep;
  n: number | null;
  total: number;
  selected: boolean;
  count: number;
  dirty: boolean;
  editing: boolean;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onSelect: () => void;
}

/**
 * One tab. Its explanation opens on the tab's own name: on hover and while the tab has a keyboard focus,
 * and closes on Escape, blur or a tap elsewhere. The tab is described by that text, and the open
 * step repeats it under its title for touch and screen-reader users.
 */
function StepTab({ idPrefix, step, n, total, selected, count, dirty, editing, onKeyDown, onSelect }: StepTabProps) {
  const { t } = useTranslation();
  const { open, setOpen, rootRef } = useInfoTip();
  const tabRef = useRef<HTMLButtonElement>(null);
  const tipId = `${idPrefix}-tip-${step}`;

  return (
    <span
      role="presentation"
      ref={(el) => { rootRef.current = el; }}
      className="relative flex min-w-0 sm:inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={tabRef}
        type="button"
        role="tab"
        id={`${idPrefix}-tab-${step}`}
        aria-selected={selected}
        aria-controls={`${idPrefix}-panel-${step}`}
        aria-describedby={tipId}
        tabIndex={selected ? 0 : -1}
        onKeyDown={onKeyDown}
        // Only a keyboard focus opens it: the focus a sheet puts on its first tab when it opens is not one
        onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setOpen(true); }}
        onBlur={() => setOpen(false)}
        onClick={onSelect}
        className={clsx(
          "relative w-full sm:w-auto min-w-0 flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 px-1 sm:px-2.5 pt-1 pb-2 text-xs sm:text-sm -mb-px border-b-2 cursor-pointer transition-colors rounded-t outline-none focus-visible:ring-2 focus-visible:ring-primary",
          selected ? "border-primary text-heading font-body-semibold" : "border-transparent text-muted hover:text-body",
        )}
      >
        {n !== null && <span aria-hidden="true" className="w-5 h-5 rounded-full bg-surface-hover text-xs flex items-center justify-center">{n}</span>}
        {/* Numbered, the name read out carries the place too: "Step 2 of 4: Outbound" */}
        {n !== null && (
          <span className="sr-only">
            {t("emailAddresses.stepHeading").replace("{n}", String(n)).replace("{total}", String(total)).replace("{label}", t(stepLabelKey(step)))}
          </span>
        )}
        <span className="flex items-center gap-1 max-w-full min-w-0">
          <span aria-hidden={n !== null || undefined} className="whitespace-nowrap truncate">
            {t(stepLabelKey(step))}
          </span>
          {dirty && (
            <>
              {/* The dot is not the only sign: a tooltip on it, and the words for screen readers */}
              <span aria-hidden="true" title={t("emailAddresses.stepUnsaved")} className="shrink-0 w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span className="sr-only">, {t("emailAddresses.stepUnsaved")}</span>
            </>
          )}
          {count > 0 && (
            <>
              {/* On a phone it sits on the corner, so the four names keep their whole width */}
              <span aria-hidden="true" className="absolute top-0 right-0 sm:static shrink-0 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-xs font-body-semibold flex items-center justify-center">{count}</span>
              <span className="sr-only">, {t("emailAddresses.stepErrorCount").replace("{n}", String(count))}</span>
            </>
          )}
        </span>
      </button>
      <InfoTipBubble id={tipId} text={t(stepInfoKey(step, editing))} open={open} anchorRef={tabRef} />
    </span>
  );
}
