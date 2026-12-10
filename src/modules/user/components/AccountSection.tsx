import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Button from "@modules/app/modules/ui/components/Button/Button";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import UserAvatar from "./UserAvatar";
import useUser from "../hooks/useUser";
import { updateName, uploadAvatar, deleteAvatar, importAvatar } from "../services/auth.service";
import { AvatarImportSource } from "../domain/auth-user";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import useTranslation from "@modules/app/i18n/useTranslation";
import { TranslationKey } from "@modules/app/i18n/translations";
import { Link } from "react-router";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import { listWorkspaces, Workspace } from "@modules/workspace/services/workspace.service";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
// Two words give their first letters, as in the workspace switcher; one word, its first two
const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return (parts.length >= 2 ? parts[0][0] + parts[1][0] : name.trim().slice(0, 2)).toUpperCase();
};

const AVATAR_MAX_BYTES = 1024 * 1024;
const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];
const SOURCE_NAMES: Record<AvatarImportSource, string> = { matrix: "Matrix", gravatar: "Gravatar" };
/** The reasons the server gives for not importing, and what to tell the person for each. */
const IMPORT_ERRORS: Record<string, TranslationKey> = {
  "avatar-source-not-linked": "settings.avatarImportNotLinked",
  "avatar-source-empty": "settings.avatarImportEmpty",
  "avatar-source-unreachable": "settings.avatarImportUnreachable",
  "avatar-source-unusable": "settings.avatarImportUnusable",
};

export default function AccountSection() {
  const { user, setUser } = useUser();
  const { t, tEnum } = useTranslation();
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [importing, setImporting] = useState<AvatarImportSource | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // A system admin lists every workspace; here only those they are a member of
    listWorkspaces().then((list) => setWorkspaces(list.filter((w) => w.role))).catch(() => setWorkspaces([]));
  }, []);

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName);
      setLastName(user.lastName);
    }
  }, [user]);

  if (!user) return null;

  const nameChanged = firstName !== user.firstName || lastName !== user.lastName;
  const nameValid = firstName.trim().length > 0 && lastName.trim().length > 0;

  const handleSave = async () => {
    if (!nameValid) return;
    setSaving(true);
    try {
      // Show what was stored, not what was typed: the server strips markup from names
      const saved = await updateName(firstName.trim(), lastName.trim());
      setUser({ ...user, firstName: saved.firstName, lastName: saved.lastName });
    } catch {
      toast.error("Failed to update name");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // The backend accepts avatars up to 1 MB in PNG, JPEG or WebP
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error(t("settings.avatarTooLarge"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error(t("settings.avatarWrongType"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setUploadingAvatar(true);
    try {
      const { avatarUrl } = await uploadAvatar(file);
      setUser({ ...user, avatarUrl });
    } catch {
      toast.error("Failed to upload avatar");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAvatarDelete = async () => {
    setUploadingAvatar(true);
    try {
      await deleteAvatar();
      setUser({ ...user, avatarUrl: null });
    } catch {
      toast.error("Failed to delete avatar");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleImport = async (source: AvatarImportSource) => {
    setImporting(source);
    try {
      // The picture becomes their own photo, replacing the one they had
      const { avatarUrl } = await importAvatar(source);
      setUser({ ...user, avatarUrl });
      toast.success(t("settings.avatarImported").replace("{source}", SOURCE_NAMES[source]));
    } catch (error) {
      const key = IMPORT_ERRORS[(error as HttpResponseError).code ?? ""] ?? "settings.avatarImportFailed";
      toast.error(t(key).replace("{source}", SOURCE_NAMES[source]));
    } finally {
      setImporting(null);
    }
  };

  // Matrix once linked; Gravatar needs no account here
  const importSources: AvatarImportSource[] = [
    ...(user.avatarImport.matrix ? ["matrix" as const] : []),
    "gravatar",
  ];

  const cardTitle = "text-sm font-body-semibold text-heading";

  return (
    <div className="w-full space-y-4">
      <div>
        <h2 className="text-lg font-body-bold text-heading">{t("settings.profile")}</h2>
        <p className="text-sm text-muted mt-0.5">{t("settings.profileLead")}</p>
      </div>

      <div data-setting="account-avatar">
        <Card className="p-5">
          <p className={cardTitle}>{t("settings.avatar")}</p>
          <p className="text-xs text-muted mt-1 mb-4">{t("settings.avatarHint")}</p>
          <div className="flex items-center gap-4">
            <UserAvatar avatarUrl={user.avatarUrl} userId={user.id} firstName={user.firstName} lastName={user.lastName} size="lg" />
            <div className="flex flex-col items-start gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <Button
                size="xs"
                color="light"
                onClick={() => fileInputRef.current?.click()}
                loading={uploadingAvatar}
              >
                {user.avatarUrl ? t("settings.changeAvatar") : t("settings.uploadAvatar")}
              </Button>
              {user.avatarUrl && (
                <button
                  onClick={handleAvatarDelete}
                  className="text-xs text-danger hover:underline cursor-pointer"
                  disabled={uploadingAvatar}
                >
                  {t("settings.removeAvatar")}
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-border-row">
            <div className="flex flex-wrap items-center gap-2">
              <p id="avatar-import-label" className="text-xs font-body-semibold text-heading mr-1">{t("settings.avatarImportFrom")}</p>
              <div role="group" aria-labelledby="avatar-import-label" className="flex flex-wrap gap-2">
                {importSources.map((source) => (
                  <Button
                    key={source}
                    size="xs"
                    color="light"
                    onClick={() => handleImport(source)}
                    loading={importing === source}
                    disabled={uploadingAvatar || (importing !== null && importing !== source)}
                  >
                    {SOURCE_NAMES[source]}
                  </Button>
                ))}
              </div>
            </div>
            <p className="text-xs text-muted mt-2">{t("settings.avatarImportGravatarHint")}</p>
            {!user.avatarImport.matrix && (
              <p className="text-xs text-muted mt-1">
                {t("settings.avatarImportMatrixUnlinked")}{" "}
                <Link to="/dashboard/settings/notifications" className="text-primary hover:underline">{t("settings.notifications")}</Link>.
              </p>
            )}
          </div>
        </Card>
      </div>

      <div data-setting="account-name">
        <Card className="p-5">
          <p className={`${cardTitle} mb-4`}>{t("settings.name")}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormInput label={t("settings.firstName")}>
              <Input value={firstName} onChange={setFirstName} size="sm" />
            </FormInput>
            <FormInput label={t("settings.lastName")}>
              <Input value={lastName} onChange={setLastName} size="sm" />
            </FormInput>
          </div>
          {nameChanged && (
            <div className="flex justify-end mt-3">
              <Button size="xs" color="primary" onClick={handleSave} disabled={!nameValid} loading={saving}>
                {t("settings.save")}
              </Button>
            </div>
          )}
        </Card>
      </div>

      <div data-setting="account-email">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className={cardTitle}>{t("settings.email")}</span>
            <span className="text-body font-body-medium truncate">{user.email}</span>
          </div>
        </Card>
      </div>

      {/* Where the person works and as what; only an admin of each workspace changes the role */}
      {workspaces && workspaces.length > 0 && (
        <div data-setting="account-workspaces">
          <Card className="p-5">
            <p className={cardTitle}>{t("settings.yourWorkspaces")}</p>
            <p className="text-xs text-muted mt-1 mb-3">{t("settings.yourWorkspacesHint")}</p>
            <ul className="divide-y divide-border-row">
              {workspaces.map((ws) => (
                <li key={ws.id} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden="true" className="w-7 h-7 rounded-md bg-primary/10 text-primary text-exs font-body-bold grid place-items-center shrink-0">
                    {initials(ws.name)}
                  </span>
                  <Link to={workspacePath(ws.slug)} className="flex-1 min-w-0 truncate text-sm font-body-semibold text-heading hover:text-primary">
                    {ws.name}
                  </Link>
                  {ws.role && <StatusBadge label={tEnum("role", ws.role)} color="gray" size="xs" />}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
