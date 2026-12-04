import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import useTranslation from "@modules/app/i18n/useTranslation";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import Button from "@modules/app/modules/ui/components/Button/Button";
import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import { getSafetySettings, updateSafetySettings, type AbuseAlertLimits, type MailWhileSuspended, type SafetySettings } from "../services/admin.service";

const MODES: MailWhileSuspended[] = ["quiet", "normal", "discard"];

type LimitKey = Exclude<keyof AbuseAlertLimits, "enabled">;
const LIMITS: { key: LimitKey; label: "safety.alerts.tickets" | "safety.alerts.emails"; group: "normal" | "new" }[] = [
  { key: "ticketsPerHour", label: "safety.alerts.tickets", group: "normal" },
  { key: "customerEmailsPerHour", label: "safety.alerts.emails", group: "normal" },
  { key: "newWorkspaceTicketsPerHour", label: "safety.alerts.tickets", group: "new" },
  { key: "newWorkspaceCustomerEmailsPerHour", label: "safety.alerts.emails", group: "new" },
];

/**
 * What the installation does around misuse: the mail that reached a suspended workspace's mailboxes,
 * and when a workspace's activity is worth an alert to the installation's admins.
 */
export default function SystemSafetySettings() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<SafetySettings | undefined>(undefined);
  const [draft, setDraft] = useState<Record<LimitKey, string>>({} as Record<LimitKey, string>);
  const [saving, setSaving] = useState(false);

  const load = (s: SafetySettings) => {
    setSettings(s);
    setDraft(Object.fromEntries(LIMITS.map(({ key }) => [key, String(s.abuseAlerts[key])])) as Record<LimitKey, string>);
  };

  useEffect(() => {
    getSafetySettings().then(load).catch(() => toast.error(t("safety.loadError")));
  }, []);

  if (!settings) return null;
  const { min, max, newWorkspaceDays } = settings.abuseAlertLimits;

  /** Saving the limits refills them from the server; any other change keeps what is being typed */
  const save = async (patch: Parameters<typeof updateSafetySettings>[0]) => {
    setSaving(true);
    try {
      const saved = await updateSafetySettings(patch);
      if (patch.abuseAlerts && Object.keys(patch.abuseAlerts).some((k) => k !== "enabled")) load(saved);
      else setSettings(saved);
      toast.success(t("safety.saved"));
    } catch (err: any) {
      if (!err?.handled) toast.error(err?.message || t("safety.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const valueOf = (key: LimitKey) => Number(draft[key]);
  const valid = (key: LimitKey) => Number.isInteger(valueOf(key)) && valueOf(key) >= min && valueOf(key) <= max;
  const dirty = LIMITS.some(({ key }) => draft[key] !== String(settings.abuseAlerts[key]));
  const allValid = LIMITS.every(({ key }) => valid(key));

  const limitInputs = (group: "normal" | "new") => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {LIMITS.filter((l) => l.group === group).map(({ key, label }) => (
        <FormInput key={key} label={t(label)}>
          <input
            type="number"
            min={min}
            max={max}
            value={draft[key]}
            onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
            disabled={saving || !settings.abuseAlerts.enabled}
            className={inputClass({ size: "sm", full: true, invalid: !valid(key), disabled: saving || !settings.abuseAlerts.enabled })}
          />
        </FormInput>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <div data-setting="system-mail-while-suspended" className="space-y-2">
        <p className="text-xs text-muted">{t("safety.mailWhileSuspendedHint")}</p>
        <FormInput label={t("safety.mailWhileSuspended")}>
          <Select
            options={MODES}
            label={(m) => t(`safety.mailWhileSuspended.${m}` as const)}
            value={(m) => m === settings.mailWhileSuspended}
            onChange={(m) => m !== settings.mailWhileSuspended && save({ mailWhileSuspended: m })}
            disabled={saving}
          />
        </FormInput>
      </div>

      <div className="border-t border-border-card pt-5 space-y-4">
        <label data-setting="system-abuse-alerts" className="flex items-center justify-between gap-4 cursor-pointer">
          <span className="min-w-0">
            <span className="block text-sm text-body">{t("safety.alerts.enabled")}</span>
            <span className="block text-xs text-muted mt-0.5">{t("safety.alerts.hint")}</span>
          </span>
          <Switch
            checked={settings.abuseAlerts.enabled}
            onChange={(enabled) => save({ abuseAlerts: { enabled } })}
            disabled={saving}
            label={t("safety.alerts.enabled")}
          />
        </label>

        <div data-setting="system-abuse-alert-limits" className="space-y-4">
          <fieldset>
            <legend className="text-sm font-body-semibold text-heading mb-2">{t("safety.alerts.normal")}</legend>
            {limitInputs("normal")}
          </fieldset>
          <fieldset>
            <legend className="text-sm font-body-semibold text-heading">{t("safety.alerts.new")}</legend>
            <p className="text-xs text-muted mb-2">{t("safety.alerts.newHint").replace("{days}", String(newWorkspaceDays))}</p>
            {limitInputs("new")}
          </fieldset>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted">{t("safety.alerts.bounds").replace("{min}", String(min)).replace("{max}", String(max))}</p>
            <Button
              size="sm"
              disabled={!dirty || !allValid || saving || !settings.abuseAlerts.enabled}
              loading={saving}
              onClick={() => save({ abuseAlerts: Object.fromEntries(LIMITS.map(({ key }) => [key, valueOf(key)])) })}
            >
              {t("common.save")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
