import { useEffect, useId, useRef, useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import useTranslation from "@modules/app/i18n/useTranslation";
import {
  ALL_ON, CUSTOMER_NOTICE_KINDS, customerNoticesOriginText, isNoticeMuted, mutedKinds, sendsEverything, sendsNothing, withNotice,
  type CustomerNotices, type CustomerNoticesMuted,
} from "@modules/shared/domain/customer-notices";
import { setTicketCustomerNotices } from "../services/ticket.service";

interface Props {
  workspaceSlug: string;
  ticketId: string;
  notices: CustomerNotices | undefined;
  /** Whoever may edit the ticket (closed ones with their own permission) may change them; the rest of the team sees them */
  canEdit: boolean;
  /** Saved: the new value, as the server returned it or as it was sent */
  onChanged: (notices: CustomerNotices) => void;
}

/**
 * The ticket's "Customer emails": a button in the header saying what is off, opening a popover with
 * each kind on or off, where the setting came from and a primary "Turn all on". Turning one on
 * sends nothing from before.
 */
export default function TicketCustomerEmails({ workspaceSlug, ticketId, notices = ALL_ON, canEdit, onChanged }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const titleId = useId();

  const off = mutedKinds(notices).length;
  const nothing = sendsNothing(notices);
  const everything = sendsEverything(notices);

  // Escape or a click outside closes it; Escape gives the focus back to the button
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    panelRef.current?.querySelector<HTMLElement>("button:not([disabled]), [role=switch]")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const save = async (muted: CustomerNoticesMuted) => {
    setSaving(true);
    try {
      const result = await setTicketCustomerNotices(workspaceSlug, ticketId, muted);
      onChanged(result && result.customerNotices ? result.customerNotices : { muted });
      toast.success(t("ticketDetail.customerEmails.saved"));
    } catch (err) {
      if (!(err as { handled?: boolean })?.handled) {
        toast.error(t("ticketDetail.customerEmails.saveFailed").replace("{error}", (err as { message?: string })?.message || t("emailAddresses.noAnswer")));
      }
    } finally {
      setSaving(false);
    }
  };

  // Where it was last set, as a past fact; left out when the server does not say
  const origin = everything ? null : customerNoticesOriginText(notices.setBy, t);

  const buttonText = nothing
    ? t("ticketDetail.customerEmails.off")
    : off > 0
      ? t(off === 1 ? "ticketDetail.customerEmails.someOne" : "ticketDetail.customerEmails.some").replace("{n}", String(off))
      : t("ticketDetail.customerEmails.label");

  return (
    <div className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-body-semibold border cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary",
          off > 0
            ? "bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800"
            : "bg-surface text-muted border-border-card hover:text-body",
        )}
      >
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" />
        </svg>
        {buttonText}
        <span aria-hidden="true" className="text-xs">▾</span>
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          className="absolute left-0 top-full mt-1 z-30 w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-border-card bg-surface shadow-xl p-3 text-left"
        >
          <p id={titleId} className="text-sm font-body-semibold text-heading">{t("ticketDetail.customerEmails.title")}</p>
          {origin && <p className="text-xs text-muted mt-0.5 break-words">{origin}</p>}
          {everything && <p className="text-xs text-muted mt-0.5">{t("ticketDetail.customerEmails.allOn")}</p>}

          {canEdit && !everything && (
            <Button size="xs" className="mt-3" full loading={saving} onClick={() => save([])}>{t("ticketDetail.customerEmails.turnAllOn")}</Button>
          )}

          <ul className="mt-3 space-y-2">
            {CUSTOMER_NOTICE_KINDS.map((kind) => {
              const on = !isNoticeMuted(notices, kind);
              const nameId = `${panelId}-${kind}`;
              return (
                <li key={kind} className="flex items-center justify-between gap-3">
                  <span id={nameId} className="text-xs text-body min-w-0">{t(`customerNotices.kind.${kind}` as any)}</span>
                  <Switch
                    checked={on}
                    labelledBy={nameId}
                    busy={saving}
                    disabled={!canEdit}
                    focusableWhenDisabled
                    onChange={(next) => save(withNotice(notices.muted, kind, next))}
                  />
                </li>
              );
            })}
          </ul>

          <p className="text-xs text-muted mt-3">{canEdit ? t("ticketDetail.customerEmails.noPast") : t("ticketDetail.customerEmails.readOnly")}</p>
        </div>
      )}
    </div>
  );
}
