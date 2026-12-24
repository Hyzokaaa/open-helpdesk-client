import { useId } from "react";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import useTranslation from "@modules/app/i18n/useTranslation";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useWorkspaceFeatures from "../../hooks/useWorkspaceFeatures";
import { UnavailableFeatureLabel } from "../UnavailableFeature";
import { CUSTOMER_NOTICE_KINDS, isNoticeMuted, withNotice, type CustomerNoticeKind, type CustomerNoticesMuted } from "@modules/shared/domain/customer-notices";

interface Props {
  muted: CustomerNoticesMuted;
  /** The draft normalises it: the last box unticked sends nothing, as Outbound's switch off does */
  onChange: (muted: CustomerNoticesMuted) => void;
  /** Opens the Outbound step, where sending is turned on or off */
  onOpenOutbound: () => void;
  /** What Outbound's switch brings back when turned on: shown, greyed out, while nothing is sent */
  rememberedMuted?: CustomerNoticeKind[];
}

/**
 * The Triggers step: which events email the customers of this mailbox's new tickets. Only Outbound's
 * switch decides whether anything is sent: while it is off the boxes are disabled and show the events
 * that will come back when it is turned on. Existing tickets keep what they had.
 */
export default function MailboxCustomerEmails({ muted, onChange, onOpenOutbound, rememberedMuted = [] }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const hintId = useId();
  const nothing = muted === "all";
  const surveys = useWorkspaceFeatures(useWorkspaceSlug()).has("surveys");

  return (
    <fieldset className="mb-4 rounded-lg border border-border-card px-3 py-3" aria-labelledby={titleId} aria-describedby={hintId}>
      <legend id={titleId} className="text-xs font-body-semibold text-heading px-1">{t("emailAddresses.triggers.title")}</legend>
      {nothing && (
        <p role="note" className="mb-3 text-xs text-amber-800 dark:text-amber-300">
          {t("emailAddresses.triggers.nothingSent")}{" "}
          <button type="button" onClick={onOpenOutbound} className="text-primary hover:underline cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {t("emailAddresses.triggers.goToOutbound")}
          </button>
        </p>
      )}
      <div className="space-y-2">
        {CUSTOMER_NOTICE_KINDS.map((kind) => (
          <Checkbox
            key={kind}
            checked={nothing ? !rememberedMuted.includes(kind) : !isNoticeMuted({ muted }, kind)}
            disabled={nothing}
            onChange={(send) => onChange(withNotice(muted, kind, send))}
            label={t(`emailAddresses.triggers.kind.${kind}` as any)}
            // Ticked, it still sends none in a workspace without surveys
            hint={kind === "satisfaction-survey" && !surveys ? <UnavailableFeatureLabel /> : undefined}
          />
        ))}
      </div>
      <p id={hintId} className="text-xs text-muted mt-3">{t("customerNotices.appliesToNew")}</p>
    </fieldset>
  );
}
