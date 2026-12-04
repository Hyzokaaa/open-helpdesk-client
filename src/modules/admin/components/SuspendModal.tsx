import { useEffect, useState } from "react";
import Button from "@modules/app/modules/ui/components/Button/Button";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Textarea from "@modules/app/modules/ui/components/Textarea/Textarea";
import useTranslation from "@modules/app/i18n/useTranslation";
import { useModalLayer } from "@modules/app/modules/ui/shared/domain/modal-stack";

const REASON_MAX = 500;

interface Props {
  title: string;
  /** What suspending does to this person or workspace, said before it is done */
  message: string;
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

/**
 * Suspending asks for a reason: members of a suspended workspace see it, and the audit log keeps
 * it, so whoever reactivates later knows why it was done.
 */
export default function SuspendModal({ title, message, busy = false, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  const layer = useModalLayer();
  const [reason, setReason] = useState("");
  const valid = reason.trim().length > 0 && reason.length <= REASON_MAX;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && layer.isTop() && !busy) onCancel();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onCancel, layer, busy]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40" onClick={busy ? undefined : onCancel}>
      <div className="bg-surface rounded-lg shadow-xl w-full max-w-md mx-4 p-6" role="dialog" aria-modal="true" aria-labelledby="suspend-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="suspend-title" className="text-base font-body-bold text-heading mb-1">{title}</h3>
        <p className="text-sm text-muted mb-3">{message}</p>
        <form onSubmit={(e) => { e.preventDefault(); if (valid && !busy) onConfirm(reason.trim()); }}>
          <FormInput label={t("suspension.reasonLabel")} required>
            <Textarea value={reason} onChange={setReason} placeholder={t("suspension.reasonPlaceholder")} disabled={busy} />
          </FormInput>
          <p className={reason.length > REASON_MAX ? "text-exs text-danger -mt-2" : "text-exs text-muted -mt-2"}>
            {t("suspension.reasonHint")} ({reason.length}/{REASON_MAX})
          </p>
          <div className="flex justify-end gap-2 mt-6">
            <Button size="sm" color="light" onClick={onCancel} disabled={busy}>{t("workspaceDelete.cancel")}</Button>
            <Button size="sm" color="danger" type="submit" disabled={!valid} loading={busy}>{t("suspension.confirm")}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
