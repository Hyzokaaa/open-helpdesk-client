import { useCallback, useRef, useState } from "react";
import { toast } from "react-toastify";
import useTranslation from "@modules/app/i18n/useTranslation";

export type FieldStatus = "idle" | "saving" | "saved";

/** How long "Saved ✓" stays beside the field. */
const SAVED_MS = 2000;

/**
 * Saving one field at a time, each with its own state: only the field being saved waits, it says
 * "Saved ✓" for a moment, and an error is a toast while the field goes back to what it was (the
 * caller's `revert`).
 */
export function useFieldSave() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Record<string, FieldStatus>>({});
  const timers = useRef<Record<string, number>>({});

  const statusOf = useCallback((field: string): FieldStatus => status[field] ?? "idle", [status]);

  const save = useCallback(async (field: string, work: () => Promise<void>, revert?: () => void): Promise<boolean> => {
    window.clearTimeout(timers.current[field]);
    setStatus((s) => ({ ...s, [field]: "saving" }));
    try {
      await work();
      setStatus((s) => ({ ...s, [field]: "saved" }));
      timers.current[field] = window.setTimeout(() => setStatus((s) => ({ ...s, [field]: "idle" })), SAVED_MS);
      return true;
    } catch (err: any) {
      revert?.();
      setStatus((s) => ({ ...s, [field]: "idle" }));
      if (!err?.handled) toast.error(err?.message || t("person.saveError"));
      return false;
    }
  }, [t]);

  return { statusOf, save };
}
