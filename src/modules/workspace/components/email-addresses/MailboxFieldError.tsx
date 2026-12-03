import useTranslation from "@modules/app/i18n/useTranslation";
import { errorMessageKey, type MailboxFieldError as FieldError } from "@modules/workspace/domain/mailbox-form-steps";

/** The message under a field the submit found wrong; its id is what the field's aria-describedby points at. */
export default function MailboxFieldError({ id, error }: { id: string; error: FieldError | null }) {
  const { t } = useTranslation();
  if (!error) return null;
  return <p id={id} className="text-xs text-red-600 dark:text-red-400 mt-1">{t(errorMessageKey(error) as any)}</p>;
}

const FOCUSABLE = "input:not([type=hidden]):not([disabled]), button:not([disabled]), select, textarea";

/**
 * Moves the focus to a field the submit found wrong: the first control inside the element marked
 * with its name (data-mailbox-field), within the given form.
 */
export function focusMailboxField(root: HTMLElement | null, field: string) {
  const holder = root?.querySelector<HTMLElement>(`[data-mailbox-field="${field}"]`);
  // A field can name the part to land on (the date of "From a date…", the alias input), else its first control
  const scope = holder?.querySelector<HTMLElement>("[data-mailbox-focus]") ?? holder;
  const control = scope?.matches(FOCUSABLE) ? scope : scope?.querySelector<HTMLElement>(FOCUSABLE);
  (control ?? holder)?.focus();
  holder?.scrollIntoView?.({ block: "center" });
}
