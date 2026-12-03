import { useState, useMemo } from "react";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import Select from "@modules/app/modules/ui/components/Select/Select";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import useUser from "../hooks/useUser";
import useTheme from "@modules/app/hooks/useTheme";
import { Theme } from "@modules/app/context/theme-context";
import { updateLanguage, updateTheme, updateDateFormat, updateTimezone } from "../services/auth.service";
import { LOCAL_STORAGE_KEY, LocalStorage } from "@modules/app/domain/core/local-storage";
import useTranslation from "@modules/app/i18n/useTranslation";
import { UI_LANGUAGES } from "@modules/app/i18n/translations";
import useExtensions from "@modules/app/extensions/useExtensions";
import { DATE_FORMATS, THEMES, TimezoneOption, buildTimezoneOptions } from "../domain/preference-options";


export default function PreferencesSection() {
  const { user, setUser } = useUser();
  const { setTheme } = useTheme();
  const { t } = useTranslation();
  const { PreferencesExtra } = useExtensions();
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleLanguageChange = async (lang: { code: string; label: string }) => {
    setSaving(true);
    try {
      await updateLanguage(lang.code);
      setUser({ ...user, language: lang.code });
      LocalStorage.set(LOCAL_STORAGE_KEY.LANGUAGE, lang.code);
      toast.success(
        lang.code === "es" ? "Idioma actualizado" : "Language updated",
      );
    } catch {
      toast.error("Failed to update language");
    } finally {
      setSaving(false);
    }
  };

  const handleThemeChange = async (option: { code: string; labelKey: string }) => {
    setSaving(true);
    try {
      await updateTheme(option.code);
      setUser({ ...user, theme: option.code });

      if (option.code === "system") {
        const resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        setTheme(resolved as Theme);
      } else {
        setTheme(option.code as Theme);
      }
    } catch {
      toast.error("Failed to update theme");
    } finally {
      setSaving(false);
    }
  };

  const handleDateFormatChange = async (option: { code: string; labelKey: string }) => {
    setSaving(true);
    try {
      await updateDateFormat(option.code);
      setUser({ ...user, dateFormat: option.code });
      toast.success(t("settings.preferences"));
    } catch {
      toast.error("Failed to update date format");
    } finally {
      setSaving(false);
    }
  };

  const timezoneOptions = useMemo(() => buildTimezoneOptions(t("preferences.timezoneAuto")), [t]);

  const handleTimezoneChange = async (option: TimezoneOption) => {
    setSaving(true);
    try {
      await updateTimezone(option.code);
      setUser({ ...user, timezone: option.code });
      toast.success(t("settings.preferences"));
    } catch {
      toast.error("Failed to update timezone");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full">
    <Card className="p-5">
      <p className="text-sm font-body-semibold text-heading mb-4">
        {t("settings.preferences")}
      </p>

      <div data-setting="account-language">
        <FormInput label={t("settings.language")}>
          <Select
            options={[...UI_LANGUAGES]}
            label={(l) => l.label}
            value={(l) => l.code === user.language}
            onChange={handleLanguageChange}
            disabled={saving}
          />
        </FormInput>
      </div>

      <div data-setting="account-theme">
        <FormInput label={t("settings.theme")}>
          <Select
            options={[...THEMES]}
            label={(o) => t(o.labelKey)}
            value={(o) => o.code === user.theme}
            onChange={handleThemeChange}
            disabled={saving}
          />
        </FormInput>
      </div>

      <div data-setting="account-date-format">
        <FormInput label={t("preferences.dateFormat")}>
          <Select
            options={[...DATE_FORMATS]}
            label={(o) => t(o.labelKey)}
            value={(o) => o.code === user.dateFormat}
            onChange={handleDateFormatChange}
            disabled={saving}
          />
        </FormInput>
      </div>

      <div data-setting="account-timezone">
        <FormInput label={t("preferences.timezone")}>
          <Select
            options={timezoneOptions}
            label={(o) => o.label}
            value={(o) => o.code === user.timezone}
            onChange={handleTimezoneChange}
            disabled={saving}
          />
        </FormInput>
      </div>
      {PreferencesExtra && <PreferencesExtra />}
    </Card>
    </div>
  );
}
