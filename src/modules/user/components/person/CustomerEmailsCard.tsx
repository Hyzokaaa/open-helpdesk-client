import { ReactNode } from "react";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import useTranslation from "@modules/app/i18n/useTranslation";
import { CUSTOMER_NOTICE_KINDS, type CustomerNoticeKind } from "@modules/shared/domain/customer-notices";
import { SavedMark, SettingCard } from "./PersonParts";
import type { FieldStatus } from "./useFieldSave";

interface Props {
  /** No email at all from this workspace (by hand or by a rule). */
  allStopped: boolean;
  /** Who stopped them all, when someone did. */
  stoppedBy?: ReactNode;
  muted: CustomerNoticeKind[];
  status: FieldStatus;
  onAllChange: (send: boolean) => void;
  onKindChange: (kind: CustomerNoticeKind, send: boolean) => void;
}

/**
 * The emails a contact gets from the workspace, by kind, like the team's notification table: a
 * switch for all of them, then one per kind. A mailbox or a ticket can still mute more; the most
 * restrictive wins.
 */
export default function CustomerEmailsCard({ allStopped, stoppedBy, muted, status, onAllChange, onKindChange }: Props) {
  const { t } = useTranslation();
  const busy = status === "saving";

  return (
    <SettingCard title={t("person.customerEmails")} hint={t("person.customerEmailsHint")}>
      <div className="flex justify-end -mt-2 mb-1"><SavedMark status={status} /></div>
      <div role="table" aria-label={t("person.customerEmails")} className="text-sm">
        <div role="row" className="flex items-center gap-3 px-3 py-3 rounded-lg bg-surface-hover">
          <span role="cell" className="flex-1 min-w-0">
            <span className="block font-body-semibold text-heading">{t("person.allEmails")}</span>
            <span className="block text-xs text-muted">{t("person.allEmailsHint")}</span>
            {allStopped && stoppedBy && <span className="block text-xs text-secondary-text mt-1">{stoppedBy}</span>}
          </span>
          <span role="cell" className="w-14 shrink-0 flex justify-center">
            <Switch checked={!allStopped} disabled={busy} onChange={onAllChange} label={t("person.allEmails")} />
          </span>
        </div>
        <div className="divide-y divide-border-row">
          {CUSTOMER_NOTICE_KINDS.map((kind) => (
            <div key={kind} role="row" className="flex items-center gap-3 px-3 py-2.5">
              <span role="cell" className="flex-1 min-w-0 text-heading font-body-medium">{t(`emailAddresses.triggers.kind.${kind}` as never)}</span>
              <span role="cell" className="w-14 shrink-0 flex justify-center">
                <Switch
                  checked={!allStopped && !muted.includes(kind)}
                  disabled={busy || allStopped}
                  onChange={(send) => onKindChange(kind, send)}
                  label={t(`emailAddresses.triggers.kind.${kind}` as never)}
                />
              </span>
            </div>
          ))}
        </div>
      </div>
    </SettingCard>
  );
}
