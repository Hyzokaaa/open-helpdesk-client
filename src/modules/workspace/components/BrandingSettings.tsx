import ImageUploadField from "@modules/app/modules/ui/components/ImageUploadField/ImageUploadField";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Button from "@modules/app/modules/ui/components/Button/Button";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUnsavedChanges from "@modules/app/hooks/useUnsavedChanges";
import { setBranding, uploadLogo, deleteLogo, uploadIcon, deleteIcon } from "../services/workspace.service";
import { getSystemBranding, type SystemBranding } from "@modules/admin/services/system-branding.service";

interface Props {
  slug: string;
  appName: string | null;
  appSubtitle: string | null;
  logo: string | null;
  icon: string | null;
  onUpdate: (appName: string | null, appSubtitle: string | null, logo: string | null, icon: string | null) => void;
}

export default function BrandingSettings({ slug, appName, appSubtitle, logo, icon, onUpdate }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState(appName ?? "");
  const [subtitle, setSubtitle] = useState(appSubtitle ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [system, setSystem] = useState<SystemBranding | null>(null);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [deletingIcon, setDeletingIcon] = useState(false);

  useEffect(() => {
    getSystemBranding().then(setSystem).catch(() => {});
  }, []);

  const systemName = system?.appName ?? "";
  const systemSubtitle = system?.appSubtitle ?? "";
  const systemLogo = system?.logo ?? null;

  const nameChanged = name.trim() !== (appName ?? "");
  const subtitleChanged = subtitle.trim() !== (appSubtitle ?? "");
  const hasChanges = nameChanged || subtitleChanged;
  useUnsavedChanges(hasChanges);

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await setBranding(slug, {
        appName: name.trim() || null,
        appSubtitle: subtitle.trim() || null,
      });
      onUpdate(result.appName, result.appSubtitle, logo, icon);
      toast.success(t("branding.savedReload"));
    } catch {
      toast.error(t("branding.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const handleResetField = async (field: "appName" | "appSubtitle") => {
    setSaving(true);
    try {
      const result = await setBranding(slug, { [field]: null });
      if (field === "appName") setName("");
      if (field === "appSubtitle") setSubtitle("");
      onUpdate(result.appName, result.appSubtitle, logo, icon);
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
      const result = await uploadLogo(slug, file);
      onUpdate(appName, appSubtitle, result.logo, icon);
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
      await deleteLogo(slug);
      onUpdate(appName, appSubtitle, null, icon);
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
      const result = await uploadIcon(slug, file);
      onUpdate(appName, appSubtitle, logo, result.icon);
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
      await deleteIcon(slug);
      onUpdate(appName, appSubtitle, logo, null);
      toast.success(t("branding.savedReload"));
    } catch {
      toast.error(t("branding.saveError"));
    } finally {
      setDeletingIcon(false);
    }
  };

  return (
    <div className="space-y-4">
      <div data-setting="branding-app-name">
        <FormInput label={t("branding.appName")} className="!mb-0">
          {appName && (
            <div className="flex justify-end -mt-6 mb-1">
              <button type="button" className="text-exs text-primary hover:underline" onClick={() => handleResetField("appName")}>{t("branding.resetToSystem")}</button>
            </div>
          )}
          <Input value={name} onChange={setName} placeholder={systemName || "Open Helpdesk"} />
          <p className="text-exs text-muted mt-1">
            {t("branding.appNameHint")}
            {!appName && systemName && ` ${t("branding.inheritedFromSystem")}`}
          </p>
        </FormInput>
      </div>

      <div data-setting="branding-subtitle">
        <FormInput label={t("branding.subtitle")} className="!mb-0">
          {appSubtitle && (
            <div className="flex justify-end -mt-6 mb-1">
              <button type="button" className="text-exs text-primary hover:underline" onClick={() => handleResetField("appSubtitle")}>{t("branding.resetToSystem")}</button>
            </div>
          )}
          <Input value={subtitle} onChange={setSubtitle} placeholder={systemSubtitle || ""} />
          <p className="text-exs text-muted mt-1">
            {t("branding.subtitleHint")}
            {!appSubtitle && systemSubtitle && ` ${t("branding.inheritedFromSystem")}`}
          </p>
        </FormInput>
      </div>

      <div className="flex justify-end">
        <Button size="xs" loading={saving} onClick={handleSave} disabled={!hasChanges}>{t("branding.save")}</Button>
      </div>

      <div data-setting="branding-logo" className="border-t border-border-card pt-4 mt-4">
        <ImageUploadField
          kind="logo"
          title={t("branding.logo")}
          src={logo}
          fallback={systemLogo ? { src: systemLogo, note: t("branding.inheritedFromSystem") } : null}
          uploading={uploading}
          removing={deleting}
          onPick={handleUpload}
          onRemove={handleDeleteLogo}
          onTooLarge={() => toast.error(t("branding.logoTooLarge"))}
        />
      </div>

      <div data-setting="branding-icon" className="border-t border-border-card pt-4 mt-4">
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
        <p className="text-exs text-muted">{t("branding.activationNote")}</p>
      </div>
    </div>
  );
}
