import { ReactNode, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Textarea from "@modules/app/modules/ui/components/Textarea/Textarea";
import Button from "@modules/app/modules/ui/components/Button/Button";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUnsavedChanges from "@modules/app/hooks/useUnsavedChanges";
import useConfig from "@modules/app/hooks/useConfig";
import useUser from "@modules/user/hooks/useUser";
import { hasFeature, servedDomain } from "../domain/workspace-features";
import { WorkspaceDetail, getWorkspace, updateWorkspace } from "../services/workspace.service";
import { slugProblem, slugSaveErrorKey } from "../domain/workspace-slug";
import { rememberWorkspaceSlug } from "../domain/workspace-slug-cache";
import { domainWorkspaceSlug, workspacePath } from "../domain/workspace-path";

interface Props {
  workspace: WorkspaceDetail;
  /** Its admins and the system administrators rename it and change its address; everyone else reads them. */
  canEdit: boolean;
  onUpdated: (workspace: WorkspaceDetail) => void;
  /** Where to manage who is in it; absent for whoever may not see the members. */
  membersLink?: ReactNode;
}

/** The workspace's name and description, its address and who is in it. */
export default function WorkspaceGeneralSettings({ workspace, canEdit, onUpdated, membersLink }: Props) {
  const { t, lang } = useTranslation();
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description);
  const [slug, setSlug] = useState(workspace.slug);
  // The slug is shown, not offered as a field: every workspace has one, so it can be changed but never emptied
  const [editingSlug, setEditingSlug] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingSlug, setSavingSlug] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { appUrl } = useConfig();
  const { user } = useUser();

  const typedSlug = slug.trim().toLowerCase();
  const slugChanged = editingSlug && typedSlug !== workspace.slug;
  const detailsChanged = name !== workspace.name || description !== workspace.description;
  const hasChanges = detailsChanged || slugChanged;
  const nameValid = name.trim().length > 0;
  const slugError = slugChanged ? slugProblem(typedSlug) : null;
  useUnsavedChanges(canEdit && hasChanges);
  // Renamed on its own domain: the page reloads to read the domain again, once the form is clean,
  // so leaving does not ask about changes that were saved
  const [reloadWhenClean, setReloadWhenClean] = useState(false);
  useEffect(() => {
    if (reloadWhenClean && !hasChanges) window.location.reload();
  }, [reloadWhenClean, hasChanges]);

  const showError = (e: unknown) => {
    const message = (e as { message?: string })?.message;
    const day = message?.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    toast.error(t(slugSaveErrorKey(message)).replace("{date}", day ? new Date(`${day}T12:00:00`).toLocaleDateString(lang) : ""));
  };

  const handleSave = async () => {
    if (!nameValid) return;
    setSaving(true);
    try {
      await updateWorkspace(workspace.slug, { name: name.trim(), description: description.trim() });
      toast.success(t("workspaceSettings.updated"));
      const updated = await getWorkspace(workspace.slug);
      setName(updated.name);
      setDescription(updated.description);
      onUpdated(updated);
    } catch (e) {
      showError(e);
    } finally {
      setSaving(false);
    }
  };

  const cancelSlug = () => {
    setSlug(workspace.slug);
    setEditingSlug(false);
  };

  const handleSaveSlug = async () => {
    if (!slugChanged || slugError) return;
    setSavingSlug(true);
    try {
      await updateWorkspace(workspace.slug, { slug: typedSlug });
      toast.success(t("workspaceSettings.updated"));
      const updated = await getWorkspace(typedSlug);
      setSlug(updated.slug);
      setEditingSlug(false);
      onUpdated(updated);
      // On its own domain the address has no slug, but what the page knew of the domain is now old: read it again
      if (domainWorkspaceSlug() === workspace.slug) {
        setReloadWhenClean(true);
        return;
      }
      // The page moves to the new address; the old one would also lead here
      rememberWorkspaceSlug(workspace.slug, updated.slug);
      rememberWorkspaceSlug(updated.slug, updated.slug);
      // Its settings at the new address, whichever (old) address the page was reached by
      const moved = location.pathname.includes(`/workspaces/${workspace.slug}`)
        ? location.pathname.replace(`/workspaces/${workspace.slug}`, `/workspaces/${updated.slug}`)
        : workspacePath(updated.slug, "settings/general");
      navigate(moved + location.search, { replace: true });
    } catch (e) {
      showError(e);
    } finally {
      setSavingSlug(false);
    }
  };

  // Counted by the server, for whoever may see the members
  const memberCounts = workspace.memberCounts;
  const counts = memberCounts ? [
    { label: t("workspaceSettings.admins"), value: memberCounts.admin },
    { label: t("workspaceSettings.agents"), value: memberCounts.agent },
    { label: t("workspaceSettings.users"), value: memberCounts.user },
  ] : null;

  return (
    <div className="space-y-5">
      {canEdit ? (
        <div className="space-y-3">
          <div data-setting="workspace-name">
            <FormInput label={t("workspaces.name")} required>
              <Input value={name} onChange={setName} size="sm" />
            </FormInput>
          </div>
          <div data-setting="workspace-description">
            <FormInput label={t("workspaces.description")}>
              <Textarea value={description} onChange={setDescription} height={80} />
            </FormInput>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="xs" color="light" disabled={!detailsChanged || saving} onClick={() => { setName(workspace.name); setDescription(workspace.description); }}>
              {t("discard.confirm")}
            </Button>
            <Button size="xs" color="primary" onClick={handleSave} disabled={!detailsChanged || !nameValid} loading={saving}>
              {t("settings.save")}
            </Button>
          </div>
        </div>
      ) : (
        <dl className="space-y-3 text-sm">
          <div data-setting="workspace-name">
            <dt className="text-xs text-muted">{t("workspaces.name")}</dt>
            <dd className="text-body font-body-medium">{workspace.name}</dd>
          </div>
          {workspace.description && (
            <div data-setting="workspace-description">
              <dt className="text-xs text-muted">{t("workspaces.description")}</dt>
              <dd className="text-body whitespace-pre-line">{workspace.description}</dd>
            </div>
          )}
          <p className="text-xs text-muted">{t("settingsNav.generalReadOnly")}</p>
        </dl>
      )}

      {canEdit && (
        <section data-setting="workspace-slug" className="border-t border-border-card pt-4">
          <p className="text-xs text-muted mb-1">{t("workspaceSettings.slug")}</p>
          {editingSlug ? (
            <div className="space-y-2">
              <Input value={slug} onChange={setSlug} size="sm" maxLength={50} invalid={!!slugError} describedBy="workspace-slug-hint" autoFocus />
              <p id="workspace-slug-hint" className={slugError ? "text-exs text-red-600 dark:text-red-400" : "text-exs text-muted"}>
                {slugError
                  ? t(slugError)
                  : `${t("workspaceSettings.slugHint")} ${t(user?.isSystemAdmin ? "workspaceSettings.slugLimitSystemAdmin" : "workspaceSettings.slugLimit")}`}
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-body font-body-medium font-mono break-all">{workspace.slug}</p>
              <Button size="xs" color="light" onClick={() => setEditingSlug(true)}>{t("workspaceSettings.changeSlug")}</Button>
            </div>
          )}
          {/* What it is for, and that a verified domain of its own hides it: it cannot be removed, only changed */}
          <p className="text-exs text-muted mt-2">
            {t("workspaceSettings.slugPurpose")}
            {servedDomain(workspace) && ` ${t("workspaceSettings.slugOnDomain").replace("{domain}", servedDomain(workspace)!)}`}
          </p>
          {/* Where its links lead, as typed: the installation's address carries the slug, its own domain does not */}
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-exs">
            <dt className="text-muted">{t("workspaceSettings.slugExampleApp")}</dt>
            <dd className="font-mono text-body break-all">{(appUrl ?? window.location.origin).replace(/\/$/, "")}/dashboard/workspaces/<strong>{(editingSlug ? typedSlug : workspace.slug) || "…"}</strong>/tickets</dd>
            {workspace.customDomain && hasFeature(workspace.unavailableFeatures, "custom-domain") && (
              <>
                <dt className="text-muted">{t("workspaceSettings.slugExampleDomain")}</dt>
                <dd className="font-mono text-body break-all">https://{workspace.customDomain}/tickets</dd>
              </>
            )}
          </dl>
          {editingSlug && (
            <div className="flex justify-end gap-2 mt-3">
              <Button size="xs" color="light" disabled={savingSlug} onClick={cancelSlug}>{t("common.cancel")}</Button>
              <Button size="xs" color="primary" onClick={handleSaveSlug} disabled={!slugChanged || !!slugError} loading={savingSlug}>
                {t("workspaceSettings.saveSlug")}
              </Button>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border-card pt-4">
        {!canEdit && (
        <div data-setting="workspace-slug">
          <p className="text-xs text-muted mb-1">{t("workspaceSettings.slug")}</p>
          <p className="text-sm text-body font-body-medium font-mono">{workspace.slug}</p>
        </div>
        )}
        {counts && (
        <div data-setting="workspace-members">
          <p className="text-xs text-muted mb-1">{t("sidebar.members")}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {counts.map((c) => (
              <li key={c.label}><span className="text-body font-body-semibold">{c.value}</span> <span className="text-muted">{c.label}</span></li>
            ))}
          </ul>
          {membersLink && <p className="text-xs mt-1.5">{membersLink}</p>}
        </div>
        )}
      </div>
    </div>
  );
}
