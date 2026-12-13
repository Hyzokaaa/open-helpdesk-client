import ImageUploadField from "@modules/app/modules/ui/components/ImageUploadField/ImageUploadField";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Button from "@modules/app/modules/ui/components/Button/Button";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useTranslation from "@modules/app/i18n/useTranslation";
import {
  getSystemBranding,
  updateSystemBranding,
  uploadSystemLogo,
  deleteSystemLogo,
  uploadSystemIcon,
  deleteSystemIcon,
} from "../services/system-branding.service";
import useConfig from "@modules/app/hooks/useConfig";
import AvatarStylePicker from "@modules/user/components/AvatarStylePicker";
import { effectiveAvatarStyle, type AvatarStyle } from "@modules/user/domain/avatar-style";

/** The installation's branding, a section of the system settings: name, logo, icon and avatars. */
export default function SystemBrandingSettings() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [savedName, setSavedName] = useState("");
  const [savedSubtitle, setSavedSubtitle] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [icon, setIcon] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [deletingIcon, setDeletingIcon] = useState(false);
  const { setInstallationAvatarStyle } = useConfig();
  const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>(effectiveAvatarStyle(null, null));
  const [savingAvatarStyle, setSavingAvatarStyle] = useState(false);

  useEffect(() => {
    getSystemBranding()
      .then((b) => {
        setName(b.appName ?? "");
        setSubtitle(b.appSubtitle ?? "");
        setAvatarStyle(effectiveAvatarStyle(null, b.avatarStyle));
        setSavedName(b.appName ?? "");
        setSavedSubtitle(b.appSubtitle ?? "");
        setLogo(b.logo);
        setIcon(b.icon);
      })
      .finally(() => setLoading(false));
  }, []);

  const hasChanges = name.trim() !== savedName || subtitle.trim() !== savedSubtitle;

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await updateSystemBranding({
        appName: name.trim() || null,
        appSubtitle: subtitle.trim() || null,
      });
      const n = result.appName ?? "";
      const s = result.appSubtitle ?? "";
      setName(n);
      setSubtitle(s);
      setSavedName(n);
      setSavedSubtitle(s);
      toast.success(t("branding.savedReload"));
    } catch {
      toast.error(t("branding.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const result = await uploadSystemLogo(file);
      setLogo(result.logo);
      toast.success(t("branding.savedReload"));
    } catch {
      toast.error(t("branding.saveError"));
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteLogo = async () => {
    setDeleting(true);
    try {
      await deleteSystemLogo();
      setLogo(null);
      toast.success(t("branding.savedReload"));
    } catch {
      toast.error(t("branding.saveError"));
    } finally {
      setDeleting(false);
    }
  };

  const handleUploadIcon = async (file: File) => {
    setUploadingIcon(true);
    try {
      const result = await uploadSystemIcon(file);
      setIcon(result.icon);
      toast.success(t("branding.savedReload"));
    } catch {
      toast.error(t("branding.saveError"));
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleDeleteIcon = async () => {
    setDeletingIcon(true);
    try {
      await deleteSystemIcon();
      setIcon(null);
      toast.success(t("branding.savedReload"));
    } catch {
      toast.error(t("branding.saveError"));
    } finally {
      setDeletingIcon(false);
    }
  };

  /** Saved on the click; every page outside a workspace, and the workspaces that keep it, redraw. */
  const handleAvatarStyleChange = async (style: AvatarStyle | null) => {
    if (!style) return;
    // Shown at once; put back if the server refuses it
    const previous = avatarStyle;
    setAvatarStyle(style);
    setInstallationAvatarStyle(style);
    setSavingAvatarStyle(true);
    try {
      const saved = effectiveAvatarStyle(null, (await updateSystemBranding({ avatarStyle: style })).avatarStyle);
      setAvatarStyle(saved);
      setInstallationAvatarStyle(saved);
      toast.success(t("avatarStyle.saved"));
    } catch {
      setAvatarStyle(previous);
      setInstallationAvatarStyle(previous);
      toast.error(t("avatarStyle.saveError"));
    } finally {
      setSavingAvatarStyle(false);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <p className="text-xs text-muted">{t("adminBranding.description")}</p>
        <div data-setting="system-app-name">
          <FormInput label={t("branding.appName")} className="!mb-0">
            <Input value={name} onChange={setName} placeholder="Open Helpdesk" />
            <p className="text-exs text-muted mt-1">{t("branding.appNameHint")}</p>
          </FormInput>
        </div>

        <div data-setting="system-app-subtitle">
          <FormInput label={t("branding.subtitle")} className="!mb-0">
            <Input value={subtitle} onChange={setSubtitle} placeholder="" />
            <p className="text-exs text-muted mt-1">{t("branding.subtitleHint")}</p>
          </FormInput>
        </div>

        <div className="flex justify-end">
          <Button size="xs" loading={saving} onClick={handleSave} disabled={!hasChanges}>{t("branding.save")}</Button>
        </div>

        <div data-setting="system-logo" className="border-t border-border-card pt-4 mt-4">
          <ImageUploadField
            kind="logo"
            title={t("branding.logo")}
            src={logo}
            uploading={uploading}
            removing={deleting}
            onPick={handleUpload}
            onRemove={handleDeleteLogo}
            onTooLarge={() => toast.error(t("branding.logoTooLarge"))}
          />
        </div>

        <div data-setting="system-icon" className="border-t border-border-card pt-4 mt-4">
          <ImageUploadField
            kind="icon"
            title={t("branding.icon")}
            hint={t("branding.iconWhere")}
            src={icon}
            uploading={uploadingIcon}
            removing={deletingIcon}
            onPick={handleUploadIcon}
            onRemove={handleDeleteIcon}
            onTooLarge={() => toast.error(t("branding.iconTooLarge"))}
          />
        </div>

        <div className="bg-surface-hover rounded-lg p-3 mt-4">
          <p className="text-exs text-muted">{t("adminBranding.note")}</p>
        </div>
      </div>

      <div data-setting="system-avatars" className="border-t border-border-card pt-5">
        <h3 className="text-sm font-body-semibold text-heading mb-1">{t("avatarStyle.title")}</h3>
        <p className="text-exs text-muted mb-3">{t("avatarStyle.installationHint")}</p>
        <AvatarStylePicker value={avatarStyle} disabled={savingAvatarStyle} onChange={handleAvatarStyleChange} />
      </div>
    </div>
  );
}
