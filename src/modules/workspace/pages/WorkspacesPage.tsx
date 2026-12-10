import { useEffect, useState } from "react";
import { notifyWorkspaceLive, notifyWorkspaceSuspended } from "@modules/workspace/domain/workspace-suspension";
import { Link, useNavigate } from "react-router";
import Card from "@modules/app/modules/ui/components/Card/Card";
import Button from "@modules/app/modules/ui/components/Button/Button";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import { Workspace, listWorkspaces } from "../services/workspace.service";
import useTranslation from "@modules/app/i18n/useTranslation";
import useConfig from "@modules/app/hooks/useConfig";
import useUser from "@modules/user/hooks/useUser";
import { canCreateWorkspace } from "../domain/can-create-workspace";
import useOtherWorkspaces from "../hooks/useOtherWorkspaces";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import { workspaceMatches } from "../domain/workspace-matches";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
export default function WorkspacesPage() {
  const { t, tEnum } = useTranslation();
  const navigate = useNavigate();
  const { domainWorkspaces } = useConfig();
  const { user } = useUser();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);

  const isCustomDomain = !!domainWorkspaces;
  const showCreate = canCreateWorkspace(user, isCustomDomain);
  const lockedSlug = domainWorkspaces?.length === 1 ? domainWorkspaces[0].slug : null;
  // A system admin can open every workspace: those they are not a member of follow their own
  const othersEnabled = !!user?.isSystemAdmin && !isCustomDomain && !lockedSlug;
  const others = useOtherWorkspaces(othersEnabled, 12);

  useEffect(() => {
    if (lockedSlug) {
      navigate(workspacePath(lockedSlug, `tickets`), { replace: true });
      return;
    }
    listWorkspaces()
      .then((ws) => {
        let filtered = ws;
        if (domainWorkspaces) {
          const slugs = domainWorkspaces.map((d) => d.slug);
          filtered = ws.filter((w) => slugs.includes(w.slug));
        }
        // Known as suspended at once, so opening one shows why instead of erroring
        for (const w of filtered) {
          if (w.suspended) notifyWorkspaceSuspended(w.slug, w.suspendedReason ?? null);
          else notifyWorkspaceLive(w.slug);
        }
        // Straight into the only workspace, unless it is suspended: its screen links back here.
        // Never for a system admin, who has the others to pick from
        if (filtered.length === 1 && !showCreate && !user?.isSystemAdmin && !filtered[0].suspended) {
          navigate(workspacePath(filtered[0].slug, `tickets`), { replace: true });
          return;
        }
        setWorkspaces(filtered);
      })
      .finally(() => setLoading(false));
  }, [lockedSlug]);

  if (loading || lockedSlug) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;

  // One search at the top for both lists: your own filtered here, the others asked to the server
  const query = others.query;
  const showSearch = othersEnabled || workspaces.length > 6;
  const own = workspaces.filter((ws) => workspaceMatches(ws, query));
  const showOthers = others.items.length > 0 || (!query && others.total > 0);
  const noMatch = !!query && own.length === 0 && others.items.length === 0 && !others.loading;

  const roleColor = (role: string | null) => {
    if (role === "admin") return "primary" as const;
    if (role === "agent") return "blue" as const;
    return "gray" as const;
  };

  const card = (ws: Workspace) => (
    <Card
      key={ws.id}
      onClick={() => {}}
      className="p-5 hover:border-primary-300 hover:shadow-md"
    >
      <Link
        to={workspacePath(ws.slug, `tickets`)}
        className="block"
      >
        <div className="flex items-start justify-between mb-2">
          <h3 className="text-sm font-body-bold text-heading truncate">{ws.name}</h3>
          {ws.suspended
            ? <StatusBadge label={t("workspaceSuspended.badge")} color="red" size="xs" />
            : <StatusBadge label={ws.role ? tEnum("role", ws.role) : t("workspaces.notMember")} color={roleColor(ws.role)} size="xs" />}
        </div>
        <p className="text-xs text-muted line-clamp-2 min-h-[2rem]">
          {ws.description || t("workspaces.noDescription")}
        </p>
      </Link>
    </Card>
  );

  return (
    <div className="w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <h2 className="text-lg font-body-bold text-heading">{t("workspaces.title")}</h2>
        <div className="flex items-center gap-3">
          {showSearch && (
            <SearchInput value={others.search} onChange={others.setSearch} placeholder={t("workspaces.searchOthers")} />
          )}
          {workspaces.length > 0 && showCreate && (
            <Button size="sm" className="shrink-0" onClick={() => navigate("/dashboard/workspaces/new")}>
              {t("workspaces.new")}
            </Button>
          )}
        </div>
      </div>

      {noMatch ? (
        <p className="text-sm text-muted py-6 text-center">{t("workspaces.othersNone").replace("{query}", query)}</p>
      ) : query ? (
        own.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {own.map(card)}
          </div>
        )
      ) : workspaces.length === 0 ? (
        <EmptyState
          bordered
          icon="adminWorkspaces"
          title={t("workspaces.emptyHome")}
          description={t("emptyState.workspaces.description")}
          action={showCreate && (
            <Button size="sm" onClick={() => navigate("/dashboard/workspaces/new")}>
              {t("workspaces.createFirst")}
            </Button>
          )}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspaces.map(card)}
        </div>
      )}

      {showOthers && !noMatch && (
        <section aria-labelledby="other-workspaces" className={query && own.length === 0 ? "" : "mt-10"}>
          <div className="mb-4">
            <h2 id="other-workspaces" className="text-sm font-body-bold text-heading">
              {t("workspaces.others")} <span className="text-muted font-body-medium">· {others.total}</span>
            </h2>
            <p className="text-xs text-muted mt-0.5">{t("workspaces.othersHint")}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {others.items.map(card)}
          </div>
          {others.hasMore && (
            <div className="flex justify-center mt-6">
              <Button size="sm" color="light" loading={others.loading} onClick={others.loadMore}>{t("workspaces.showMore")}</Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
