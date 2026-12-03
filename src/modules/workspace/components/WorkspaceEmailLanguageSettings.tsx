import { useState } from "react";
import { toast } from "react-toastify";
import Select from "@modules/app/modules/ui/components/Select/Select";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUser from "@modules/user/hooks/useUser";
import { LOCAL_STORAGE_KEY, LocalStorage } from "@modules/app/domain/core/local-storage";
import { UI_LANGUAGES, uiLanguageOf } from "@modules/app/i18n/translations";
import { applyWorkspaceDefaultLanguage, updateWorkspaceDefaultLanguage } from "../services/workspace.service";
import { getProfile } from "@modules/user/services/auth.service";

interface Props {
  slug: string;
  initial: string | null;
  /** Whether an admin picked it; one taken from the creator only reaches invitations and Matrix rooms */
  initialChosen: boolean;
}

/**
 * The workspace's default language: its portal, its sign-in page on its own domain, new members,
 * invitations and Matrix rooms, once an admin picks it. Anyone with an account keeps their own.
 */
export default function WorkspaceEmailLanguageSettings({ slug, initial, initialChosen }: Props) {
  const { t } = useTranslation();
  const { user, setUser } = useUser();
  const [language, setLanguage] = useState<string | null>(initial);
  const [chosen, setChosen] = useState(initialChosen);
  const [confirmApply, setConfirmApply] = useState(false);
  const [applying, setApplying] = useState(false);
  const languageLabel = language ? uiLanguageOf(language).label : "";

  const change = async (next: string) => {
    const previous = { language, chosen };
    setLanguage(next);
    setChosen(true);
    try {
      await updateWorkspaceDefaultLanguage(slug, next);
      toast.success(t("workspaceEmailLanguage.saved"));
    } catch (err: any) {
      setLanguage(previous.language);
      setChosen(previous.chosen);
      if (!err?.handled) toast.error(err?.message || t("workspaceEmailLanguage.saveError"));
    }
  };

  const apply = async () => {
    setConfirmApply(false);
    setApplying(true);
    try {
      const result = await applyWorkspaceDefaultLanguage(slug);
      // Whoever applies it is a member too: the app switches now rather than on the next visit,
      // unless they picked their own language and kept it
      const profile = await getProfile();
      if (user && user.language !== profile.language) {
        setUser({ ...user, language: profile.language });
        LocalStorage.set(LOCAL_STORAGE_KEY.LANGUAGE, profile.language);
      }
      const label = uiLanguageOf(result.language).label;
      const done = result.changed > 0 || result.kept > 0 ? t("workspaceEmailLanguage.applied") : t("workspaceEmailLanguage.appliedNone");
      const kept = result.kept > 0 ? `. ${t("workspaceEmailLanguage.appliedKept")}` : "";
      toast.success(
        (done + kept)
          .replace("{changed}", String(result.changed))
          .replace("{members}", String(result.members))
          .replace("{kept}", String(result.kept))
          .replace("{language}", label),
      );
    } catch (err: any) {
      if (!err?.handled) toast.error(err?.message || t("workspaceEmailLanguage.applyError"));
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">{t("workspaceEmailLanguage.description")}</p>
      <div data-setting="workspace-language">
        <FormInput label={t("workspaceEmailLanguage.label")}>
          <Select
            options={[...UI_LANGUAGES]}
            label={(l) => l.label}
            value={(l) => chosen && l.code === language}
            onChange={(l) => change(l.code)}
            placeholder={language ? languageLabel : t("workspaceEmailLanguage.unset")}
          />
        </FormInput>
      </div>
      {!chosen && <p className="text-xs text-muted">{t("workspaceEmailLanguage.notChosen")}</p>}

      {chosen && language && (
        <div data-setting="apply-language-to-members" className="pt-2 flex items-center gap-3 flex-wrap">
          <Button size="sm" color="light" loading={applying} onClick={() => setConfirmApply(true)}>
            {t("workspaceEmailLanguage.apply")}
          </Button>
          <span className="text-exs text-muted">{t("workspaceEmailLanguage.applyHint")}</span>
        </div>
      )}

      {confirmApply && (
        <ConfirmModal
          title={t("workspaceEmailLanguage.applyTitle").replace("{language}", languageLabel)}
          message={t("workspaceEmailLanguage.applyConfirm").replace("{language}", languageLabel)}
          confirmLabel={t("workspaceEmailLanguage.apply")}
          onConfirm={apply}
          onCancel={() => setConfirmApply(false)}
        />
      )}
    </div>
  );
}
