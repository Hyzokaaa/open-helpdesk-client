import { useEffect } from "react";
import { Link, Navigate, Outlet, useParams } from "react-router";
import { getWorkspace } from "@modules/workspace/services/workspace.service";
import useConfig from "@modules/app/hooks/useConfig";
import useUser from "@modules/user/hooks/useUser";
import useTranslation from "@modules/app/i18n/useTranslation";
import { notifyWorkspaceLive, notifyWorkspaceSuspended, useWorkspaceSuspension } from "@modules/workspace/domain/workspace-suspension";
import WorkspaceSuspendedScreen from "@modules/workspace/components/WorkspaceSuspendedScreen";

export default function WorkspaceGuard() {
  const { workspaceSlug } = useParams();
  const { domainWorkspaces } = useConfig();
  const { user } = useUser();
  const { t } = useTranslation();
  // Learned from the API's answer, the live channel or the workspaces list
  const suspension = useWorkspaceSuspension(workspaceSlug);
  const isSystemAdmin = !!user?.isSystemAdmin;

  // The API lets a system administrator in, so nothing turns them away to tell them: they ask, for
  // the banner, also when they open the workspace by its address or reload it
  useEffect(() => {
    if (!isSystemAdmin || !workspaceSlug) return;
    getWorkspace(workspaceSlug, { silent: true })
      .then((ws) => (ws.suspended ? notifyWorkspaceSuspended(workspaceSlug, ws.suspendedReason ?? null) : notifyWorkspaceLive(workspaceSlug)))
      .catch(() => {});
  }, [isSystemAdmin, workspaceSlug]);

  if (domainWorkspaces && workspaceSlug && !domainWorkspaces.some((w) => w.slug === workspaceSlug)) {
    return <Navigate to="/dashboard" replace />;
  }
  if (suspension && !isSystemAdmin) {
    // On a custom domain of this one workspace there is nowhere to go back to
    const onlyWorkspace = domainWorkspaces?.length === 1;
    return <WorkspaceSuspendedScreen reason={suspension.reason} showBack={!onlyWorkspace} />;
  }

  return (
    <>
      {/* The installation's administrators still get in, to look into it and reactivate it */}
      {suspension && (
        <div role="status" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          <span className="font-body-semibold">{t("workspaceSuspended.title")}</span>
          {suspension.reason && <> · {t("workspaceSuspended.reason")} {suspension.reason}</>}
          {!domainWorkspaces && (
            <> · <Link to="/dashboard/admin/workspaces" className="underline">{t("workspaceSuspended.manage")}</Link></>
          )}
        </div>
      )}
      <Outlet />
    </>
  );
}
