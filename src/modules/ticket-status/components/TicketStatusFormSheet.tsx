import { useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Label from "@modules/app/modules/ui/components/Label/Label";
import useTranslation from "@modules/app/i18n/useTranslation";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import {
  TicketStatusBehaviour,
  TicketStatusDto,
  createTicketStatus,
  updateTicketStatus,
} from "../services/ticket-status.service";
import {
  BEHAVIOUR_ORDER,
  MAX_TICKET_STATUS_NAME_LENGTH,
  TICKET_STATUS_COLOR_TOKENS,
  isNameTaken,
  statusColorHex,
} from "../domain/ticket-statuses";
import NameTranslationsField from "@modules/app/components/NameTranslationsField";
import { TICKET_STATUS_ERRORS, TicketStatusErrorField } from "../domain/ticket-status-errors";

interface Props {
  slug: string;
  /** The one being edited; none to create a new one. */
  status: TicketStatusDto | null;
  statuses: TicketStatusDto[];
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Creates a status, asking first what happens to a ticket in it (fixed from then on), or edits the
 * name and colour of one. A built-in status reads in each person's language until it is renamed;
 * left empty, it gets its built-in name back. Its translations show under the name.
 */
export default function TicketStatusFormSheet({ slug, status, statuses, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const tr = t as (key: string) => string;
  const [behaviour, setBehaviour] = useState<TicketStatusBehaviour | null>(status?.behaviour ?? null);
  const [name, setName] = useState(status?.name ?? "");
  const [color, setColor] = useState(status?.color ?? "blue");
  const [errors, setErrors] = useState<Partial<Record<TicketStatusErrorField, string>>>({});
  const [saving, setSaving] = useState(false);

  const editing = status !== null;
  const nameOptional = editing && status.isSystem;
  const trimmed = name.trim();
  const nameError = errors.name
    ?? (trimmed && isNameTaken(statuses, trimmed, status?.id) ? t("ticketStatuses.error.nameTaken") : undefined);
  const canSave = !!behaviour && (nameOptional || !!trimmed) && !nameError;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave || !behaviour) return;
    setSaving(true);
    setErrors({});
    try {
      if (editing) {
        await updateTicketStatus(slug, status.id, { name: trimmed || null, color });
        toast.success(t("ticketStatuses.saved"));
      } else {
        await createTicketStatus(slug, { behaviour, name: trimmed, color });
        toast.success(t("ticketStatuses.created"));
      }
      onSaved();
    } catch (err) {
      const e = err as HttpResponseError;
      const known = e?.code ? TICKET_STATUS_ERRORS[e.code] : undefined;
      if (known) setErrors({ [known.field]: t(known.key) });
      else if (!e?.handled) toast.error(t("ticketStatuses.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet closeLabel={t("common.close")} onClose={onClose}>
      <h2 className="text-lg font-body-bold text-heading mb-6">
        {editing ? t("ticketStatuses.editTitle") : t("ticketStatuses.new")}
      </h2>
      <form onSubmit={submit}>
        {editing ? (
          <p className="text-xs text-muted mb-4">
            {t("ticketStatuses.behaviourFixed").replace("{behaviour}", tr(`ticketStatuses.behaviour.${status.behaviour}.title`))}
          </p>
        ) : (
          <fieldset className="mb-4" aria-describedby={errors.behaviour ? "ticket-status-behaviour-error" : undefined}>
            <legend className="mb-1.5"><Label>{t("ticketStatuses.behaviourQuestion")}</Label></legend>
            <div className="flex flex-col gap-2">
              {BEHAVIOUR_ORDER.map((b) => (
                <label
                  key={b}
                  className={clsx(
                    "flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors",
                    behaviour === b ? "border-primary bg-surface-hover" : "border-border-card hover:bg-surface-hover",
                  )}
                >
                  <input
                    type="radio"
                    name="ticket-status-behaviour"
                    className="mt-0.5 accent-primary"
                    checked={behaviour === b}
                    onChange={() => setBehaviour(b)}
                  />
                  <span>
                    <span className="block text-sm font-body-semibold text-heading">{tr(`ticketStatuses.behaviour.${b}.title`)}</span>
                    <span className="block text-xs text-muted mt-0.5">{tr(`ticketStatuses.behaviour.${b}.description`)}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted mt-2">{t("ticketStatuses.behaviourHint")}</p>
            {errors.behaviour && <p id="ticket-status-behaviour-error" className="text-exs text-red-600 dark:text-red-400 mt-1">{errors.behaviour}</p>}
          </fieldset>
        )}

        <FormInput label={t("ticketStatuses.name")} required={!nameOptional}>
          <Input
            value={name}
            onChange={(v) => { setName(v); setErrors((prev) => ({ ...prev, name: undefined })); }}
            placeholder={nameOptional ? tr(`enum.status.${status.behaviour}`) : t("ticketStatuses.namePlaceholder")}
            maxLength={MAX_TICKET_STATUS_NAME_LENGTH}
            autoFocus={editing}
            invalid={!!nameError}
            describedBy="ticket-status-name-hint"
          />
          <p id="ticket-status-name-hint" className={nameError ? "text-exs text-red-600 dark:text-red-400 mt-1" : "text-exs text-muted mt-1"}>
            {nameError ?? (nameOptional ? t("ticketStatuses.nameSystemHint") : t("ticketStatuses.nameHint"))}
          </p>
          <NameTranslationsField
            name={trimmed}
            original={status ? { name: status.name, translations: status.translations } : null}
            restoresBuiltIn={nameOptional && !trimmed}
          />
        </FormInput>

        <FormInput label={t("ticketStatuses.color")}>
          <div role="radiogroup" aria-label={t("ticketStatuses.color")} className="flex flex-wrap gap-2">
            {TICKET_STATUS_COLOR_TOKENS.map((token) => (
              <button
                key={token}
                type="button"
                role="radio"
                aria-checked={color === token}
                aria-label={tr(`ticketStatuses.colorName.${token}`)}
                title={tr(`ticketStatuses.colorName.${token}`)}
                onClick={() => setColor(token)}
                className={clsx(
                  "w-8 h-8 rounded-full border-2 cursor-pointer transition-all",
                  color === token ? "border-heading scale-110" : "border-transparent opacity-70 hover:opacity-100",
                )}
                style={{ backgroundColor: statusColorHex(token) }}
              />
            ))}
          </div>
          {errors.color && <p className="text-exs text-red-600 dark:text-red-400 mt-1">{errors.color}</p>}
        </FormInput>

        {errors.form && (
          <p role="alert" className="rounded-md bg-red-50 dark:bg-red-900/20 px-3 py-2 text-xs text-red-700 dark:text-red-300 mb-4">{errors.form}</p>
        )}

        <div className="flex justify-end gap-3">
          <Button type="button" size="sm" color="light" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" size="sm" loading={saving} disabled={!canSave}>
            {editing ? t("common.save") : t("ticketStatuses.create")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
