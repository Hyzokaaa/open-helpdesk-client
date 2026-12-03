import { useMemo } from "react";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import { UI_LANGUAGES } from "@modules/app/i18n/translations";
import { TICKET_OPEN_MODES } from "@modules/ticket/domain/ticket-open-mode";
import { DATE_FORMATS, PreferenceValues, buildTimezoneOptions } from "../domain/preference-options";
import { ReadOnlyField, SettingRow } from "./person/PersonParts";
import type { FieldStatus } from "./person/useFieldSave";

type Field = keyof PreferenceValues;

interface Props {
  value: PreferenceValues;
  /** Changeable, each saved on its own; otherwise shown as plain values (the card says why). */
  editable: boolean;
  statusOf: (field: Field) => FieldStatus;
  onChange: (field: Field, change: Partial<PreferenceValues>) => void;
}

/** Someone else's preferences, as an admin sees and changes them. */
export default function UserPreferencesEditor({ value, editable, statusOf, onChange }: Props) {
  const { t } = useTranslation();
  const timezones = useMemo(() => buildTimezoneOptions(t("preferences.timezoneOtherAuto"), false), [t]);
  const ticketModes = [
    { code: null as string | null, label: t("ticketOpenMode.eachWorkspace") },
    ...TICKET_OPEN_MODES.map((mode) => ({ code: mode as string | null, label: t(`ticketOpenMode.${mode}`) })),
  ];

  const labelOf = {
    language: UI_LANGUAGES.find((l) => l.code === value.language)?.label ?? value.language,
    timezone: timezones.find((o) => o.code === value.timezone)?.label ?? value.timezone,
    dateFormat: (() => { const f = DATE_FORMATS.find((o) => o.code === value.dateFormat); return f ? t(f.labelKey) : value.dateFormat; })(),
    ticketOpenMode: ticketModes.find((o) => o.code === value.ticketOpenMode)?.label ?? "",
  };

  if (!editable) {
    return (
      <div>
        <ReadOnlyField label={t("settings.language")} value={labelOf.language} />
        <ReadOnlyField label={t("preferences.timezone")} value={labelOf.timezone} />
        <ReadOnlyField label={t("preferences.dateFormat")} value={labelOf.dateFormat} />
        <ReadOnlyField label={t("ticketOpenMode.title")} value={labelOf.ticketOpenMode} />
      </div>
    );
  }

  const busy = (field: Field) => statusOf(field) === "saving";
  const control = "w-full sm:w-72";

  return (
    <div>
      <SettingRow label={t("settings.language")} status={statusOf("language")}>
        <div className={control}>
          <Select options={[...UI_LANGUAGES]} label={(l) => l.label} value={(l) => l.code === value.language} onChange={(l) => onChange("language", { language: l.code })} disabled={busy("language")} />
        </div>
      </SettingRow>
      <SettingRow label={t("preferences.timezone")} status={statusOf("timezone")}>
        <div className={control}>
          <Select options={timezones} label={(o) => o.label} value={(o) => o.code === value.timezone} onChange={(o) => onChange("timezone", { timezone: o.code })} disabled={busy("timezone")} />
        </div>
      </SettingRow>
      <SettingRow label={t("preferences.dateFormat")} status={statusOf("dateFormat")}>
        <div className={control}>
          <Select options={[...DATE_FORMATS]} label={(o) => t(o.labelKey)} value={(o) => o.code === value.dateFormat} onChange={(o) => onChange("dateFormat", { dateFormat: o.code })} disabled={busy("dateFormat")} />
        </div>
      </SettingRow>
      <SettingRow label={t("ticketOpenMode.title")} status={statusOf("ticketOpenMode")}>
        <div className={control}>
          <Select options={ticketModes} label={(o) => o.label} value={(o) => o.code === value.ticketOpenMode} onChange={(o) => onChange("ticketOpenMode", { ticketOpenMode: o.code })} disabled={busy("ticketOpenMode")} />
        </div>
      </SettingRow>
    </div>
  );
}
