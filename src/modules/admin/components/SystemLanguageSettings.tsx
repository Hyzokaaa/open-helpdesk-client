import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Select from "@modules/app/modules/ui/components/Select/Select";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import useTranslation from "@modules/app/i18n/useTranslation";
import { UI_LANGUAGES, setInstallationLanguage } from "@modules/app/i18n/translations";
import { getSystemLanguage, updateSystemLanguage } from "../services/system-language.service";

/** "browser" stands for no default: each visitor's browser decides */
const BROWSER = "browser";

/**
 * The installation's default language: its main sign-in page and new users start in it, unless
 * their workspace picked its own. Each person can still switch it.
 */
export default function SystemLanguageSettings() {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    getSystemLanguage().then(setLanguage).catch(() => toast.error(t("systemLanguage.loadError")));
  }, []);

  if (language === undefined) return null;

  const options = [{ code: BROWSER, label: t("systemLanguage.browser") }, ...UI_LANGUAGES];

  const change = async (code: string) => {
    const next = code === BROWSER ? null : code;
    if (next === language) return;
    const previous = language;
    setLanguage(next);
    try {
      await updateSystemLanguage(next);
      setInstallationLanguage(next);
      toast.success(t("systemLanguage.saved"));
    } catch (err: any) {
      setLanguage(previous);
      if (!err?.handled) toast.error(err?.message || t("systemLanguage.saveError"));
    }
  };

  return (
    <div data-setting="system-default-language" className="space-y-2">
      <p className="text-xs text-muted">{t("systemLanguage.description")}</p>
      <FormInput label={t("systemLanguage.label")}>
        <Select
          options={options}
          label={(o) => o.label}
          value={(o) => o.code === (language ?? BROWSER)}
          onChange={(o) => change(o.code)}
        />
      </FormInput>
    </div>
  );
}
