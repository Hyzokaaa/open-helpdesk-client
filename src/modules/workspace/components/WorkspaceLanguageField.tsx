import Select from "@modules/app/modules/ui/components/Select/Select";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import useTranslation from "@modules/app/i18n/useTranslation";
import { UI_LANGUAGES, uiLanguageOf } from "@modules/app/i18n/translations";

/** The language a new workspace starts in, offered while creating it with the creator's already picked. */
export function initialWorkspaceLanguage(lang: string): string {
  return uiLanguageOf(lang).code;
}

/** Picks a workspace's default language: its portal, its sign-in page on its own domain, new members and invitations. */
export default function WorkspaceLanguageField({ value, onChange }: { value: string; onChange: (language: string) => void }) {
  const { t } = useTranslation();
  return (
    <FormInput label={t("workspaceLanguage.label")}>
      <Select
        options={[...UI_LANGUAGES]}
        label={(l) => l.label}
        value={(l) => l.code === value}
        onChange={(l) => onChange(l.code)}
      />
      <p className="text-exs text-muted mt-1.5">{t("workspaceLanguage.hint")}</p>
    </FormInput>
  );
}
