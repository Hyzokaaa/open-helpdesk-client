import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router";
import { getWorkspace, resolveWorkspaceSlug } from "@modules/workspace/services/workspace.service";
import { currentSlugOf, isSlugStale, rememberWorkspaceSlug } from "@modules/workspace/domain/workspace-slug-cache";
import useConfig from "@modules/app/hooks/useConfig";
import useUser from "@modules/user/hooks/useUser";
import useTranslation from "@modules/app/i18n/useTranslation";
import { notifyWorkspaceLive, notifyWorkspaceSuspended, useWorkspaceSuspension } from "@modules/workspace/domain/workspace-suspension";
import WorkspaceUnavailableScreen from "@modules/workspace/components/WorkspaceUnavailableScreen";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import { shortPathOnDomain } from "@modules/workspace/domain/workspace-path";

export default function WorkspaceGuard() {
  const workspaceSlug = useWorkspaceSlug();
  const { domainWorkspaces } = useConfig();
  const { user } = useUser();
  const { t } = useTranslation();
  // Learned from the API's answer, the live channel or the workspaces list
  const suspension = useWorkspaceSuspension(workspaceSlug);
  const isSystemAdmin = !!user?.isSystemAdmin;
  const location = useLocation();
  // An address it had before leads to the current one: asked on arrival, and again in the
  // background now and then, so a tab open while somebody renames the workspace follows it
  const onItsDomain = !!workspaceSlug && !!domainWorkspaces?.some((w) => w.slug === workspaceSlug);
  const [, setLearned] = useState(0);
  const current = workspaceSlug ? (onItsDomain ? workspaceSlug : currentSlugOf(workspaceSlug)) : null;
  useEffect(() => {
    if (!workspaceSlug || !isSlugStale(workspaceSlug)) return;
    let live = true;
    resolveWorkspaceSlug(workspaceSlug).then(
      (slug) => {
        rememberWorkspaceSlug(workspaceSlug, slug);
        // On its own domain what the page knew of the domain is now old: read it again
        if (onItsDomain && slug && slug !== workspaceSlug) { window.location.reload(); return; }
        if (live) setLearned((n) => n + 1);
      },
      () => {
        // No answer (no connection, say) tells nothing about the workspace: the address is taken
        // as it is, as already stale so the next page asks again
        if (currentSlugOf(workspaceSlug) !== undefined) return;
        rememberWorkspaceSlug(workspaceSlug, workspaceSlug, 0);
        if (live) setLearned((n) => n + 1);
      },
    );
    return () => { live = false; };
  }, [workspaceSlug, onItsDomain, location.pathname]);

  // The API lets a system administrator in, so nothing turns them away to tell them: they ask, for
  // the banner, also when they open the workspace by its address or reload it
  useEffect(() => {
    if (!isSystemAdmin || !workspaceSlug) return;
    getWorkspace(workspaceSlug, { silent: true })
      .then((ws) => (ws.suspended ? notifyWorkspaceSuspended(workspaceSlug, ws.suspendedReason ?? null) : notifyWorkspaceLive(workspaceSlug)))
      .catch(() => {});
  }, [isSystemAdmin, workspaceSlug]);

  if (current === undefined) return null;
  // On its own domain the team's pages live at the root: a long address there (or an old slug) goes straight to it
  const onDomain = current ? shortPathOnDomain(location.pathname, current) : null;
  if (onDomain && onDomain !== location.pathname) return <Navigate to={onDomain + location.search + location.hash} replace />;
  if (workspaceSlug && current && current !== workspaceSlug) {
    const moved = location.pathname.replace(`/workspaces/${workspaceSlug}`, `/workspaces/${current}`);
    return <Navigate to={moved + location.search + location.hash} replace />;
  }
  if (domainWorkspaces && workspaceSlug && !domainWorkspaces.some((w) => w.slug === workspaceSlug)) {
    return <Navigate to="/dashboard" replace />;
  }
  // The server knows no workspace of theirs at this address (system administrators: none at all).
  // One answer for both, as the server's, so it never tells whether somebody else's exists
  if (workspaceSlug && current === null) return <WorkspaceUnavailableScreen kind="not-found" showBack={domainWorkspaces?.length !== 1} />;
  if (suspension && !isSystemAdmin) {
    // On a custom domain of this one workspace there is nowhere to go back to
    const onlyWorkspace = domainWorkspaces?.length === 1;
    return <WorkspaceUnavailableScreen kind="suspended" reason={suspension.reason} showBack={!onlyWorkspace} />;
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
