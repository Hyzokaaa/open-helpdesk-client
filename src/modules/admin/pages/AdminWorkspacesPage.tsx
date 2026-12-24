import { useCallback, useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { toast } from "react-toastify";
import clsx from "clsx";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import Card from "@modules/app/modules/ui/components/Card/Card";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import DeleteWorkspaceModal from "@modules/workspace/components/DeleteWorkspaceModal";
import AdminDeletedWorkspaces from "../components/AdminDeletedWorkspaces";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import useListQuery from "@modules/app/hooks/useListQuery";
import WorkspaceSettingsPage from "@modules/workspace/pages/WorkspaceSettingsPage";
import useWorkspaceOpening from "@modules/workspace/hooks/useWorkspaceOpening";
import useUser from "@modules/user/hooks/useUser";
import {
  Workspace,
  createWorkspace,
  deleteWorkspace,
} from "@modules/workspace/services/workspace.service";
import useTranslation from "@modules/app/i18n/useTranslation";
import { useLeaveGuard } from "@modules/app/hooks/useUnsavedChanges";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import SuspendModal from "../components/SuspendModal";
import { WorkspaceDirectoryPage, WorkspaceDirectoryStatus, listWorkspaceDirectory, reactivateWorkspace, suspendWorkspace } from "../services/admin.service";

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
};

/** The workspace's own icon or logo when it has branding, its initials otherwise (as in the workspace switcher). */
function WorkspaceMark({ ws }: { ws: Workspace }) {
  const src = ws.icon || ws.logo;
  return src ? (
    <img src={src} alt="" className="w-8 h-8 rounded-lg object-contain bg-surface border border-border-card shrink-0" />
  ) : (
    <span aria-hidden="true" className="w-8 h-8 rounded-lg bg-primary/10 ring-1 ring-inset ring-primary/20 text-xs font-body-bold text-primary grid place-items-center shrink-0">
      {initials(ws.name)}
    </span>
  );
}

type WorkspaceSortField = "createdAt" | "name" | "slug" | "ownerName" | "memberCount" | "ticketCount";
const WORKSPACE_SORT_FIELDS: readonly WorkspaceSortField[] = ["createdAt", "name", "slug", "ownerName", "memberCount", "ticketCount"];
const STATUSES: WorkspaceDirectoryStatus[] = ["all", "active", "suspended"];
const TEXT_SORTS = ["name", "slug", "ownerName"];

/** The table's columns, each with the server field it sorts by (none: it does not sort). */
const COLUMNS: (TableColumn & { sortField?: WorkspaceSortField })[] = [
  { key: "name", labelKey: "admin.col.name", sortField: "name", hideable: false },
  { key: "slug", labelKey: "admin.col.slug", sortField: "slug" },
  { key: "members", labelKey: "admin.col.members", sortField: "memberCount" },
  { key: "tickets", labelKey: "admin.col.tickets", sortField: "ticketCount" },
  { key: "domain", labelKey: "admin.col.customDomain" },
  { key: "created", labelKey: "admin.col.created", sortField: "createdAt" },
  { key: "owner", labelKey: "admin.col.owner", sortField: "ownerName" },
];

export default function AdminWorkspacesPage() {
  const { user } = useUser();
  const { t } = useTranslation();
  const confirmLeave = useLeaveGuard();
  const formatDate = useFormatDate();

  const list = useListQuery<WorkspaceSortField>({ storageKey: "admin-workspaces-page-size", fields: WORKSPACE_SORT_FIELDS, defaultSort: { by: "createdAt", order: "desc" } });
  const [params, setParams] = useSearchParams();
  const status = (STATUSES as string[]).includes(params.get("status") ?? "") ? (params.get("status") as WorkspaceDirectoryStatus) : "all";
  const [data, setData] = useState<WorkspaceDirectoryPage | null>(null);
  const [failed, setFailed] = useState(false);
  const workspaces = data?.items ?? [];

  const [showCreateWs, setShowCreateWs] = useState(false);
  const [wsName, setWsName] = useState("");
  const [wsDescription, setWsDescription] = useState("");
  const opening = useWorkspaceOpening();
  const [creatingWs, setCreatingWs] = useState(false);
  const [confirmDeleteWs, setConfirmDeleteWs] = useState<Workspace | null>(null);
  const [deletingWs, setDeletingWs] = useState(false);
  const [deletedRefresh, setDeletedRefresh] = useState(0);
  const [editingWsSlug, setEditingWsSlug] = useState<string | null>(null);
  const [suspendingWs, setSuspendingWs] = useState<Workspace | null>(null);
  const [suspensionBusy, setSuspensionBusy] = useState(false);

  const table = useTableLayout("admin.workspaces", COLUMNS);

  const toggleSort = (field: string) => list.sortBy(field as WorkspaceSortField, TEXT_SORTS.includes(field) ? "asc" : "desc");

  const setStatus = (next: WorkspaceDirectoryStatus) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next === "all") out.delete("status");
      else out.set("status", next);
      out.delete("page");
      return out;
    });

  const fetchData = useCallback(async () => {
    setFailed(false);
    try {
      const page = await listWorkspaceDirectory({ q: list.query || undefined, status, sort: list.sort.by, order: list.sort.order, page: list.page, limit: list.limit });
      // The last workspace of a later page deleted or filtered out: show the page before
      if (page.items.length === 0 && page.total > 0 && list.page > 1) list.setPage(Math.ceil(page.total / list.limit));
      else setData(page);
    } catch {
      setFailed(true);
    }
  }, [list.query, status, list.sort.by, list.sort.order, list.page, list.limit]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (!user?.isSystemAdmin) return <Navigate to="/dashboard" replace />;

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingWs(true);
    try {
      const created = await opening.open({ kind: "create", name: wsName.trim() }, (confirmation) =>
        createWorkspace({ name: wsName, description: wsDescription, confirmation }));
      if (!created) return;
      setWsName(""); setWsDescription("");
      setShowCreateWs(false);
      fetchData();
      toast.success(t("workspaces.created"));
    } catch (err: any) { if (!err?.handled) toast.error(t("admin.createWorkspaceError")); }
    finally { setCreatingWs(false); }
  };

  const handleDeleteWorkspace = async (ws: Workspace, typedName: string) => {
    setDeletingWs(true);
    try {
      await deleteWorkspace(ws.slug, typedName);
      setConfirmDeleteWs(null);
      fetchData();
      setDeletedRefresh((n) => n + 1);
      toast.success(t("workspaceDelete.deleted"));
    } catch (err) {
      const e = err as { handled?: boolean; message?: string };
      if (!e?.handled) toast.error(e?.message || t("workspaces.deleteError"));
    } finally {
      setDeletingWs(false);
    }
  };

  const handleSuspend = async (ws: Workspace, reason: string) => {
    setSuspensionBusy(true);
    try {
      await suspendWorkspace(ws.id, reason);
      setSuspendingWs(null);
      fetchData();
      toast.success(t("suspension.workspaceSuspended"));
    } catch (err) {
      const e = err as { handled?: boolean; message?: string };
      if (!e?.handled) toast.error(e?.message || t("suspension.error"));
    } finally {
      setSuspensionBusy(false);
    }
  };

  const handleReactivate = async (ws: Workspace) => {
    try {
      await reactivateWorkspace(ws.id);
      fetchData();
      toast.success(t("suspension.workspaceReactivated"));
    } catch (err) {
      const e = err as { handled?: boolean; message?: string };
      if (!e?.handled) toast.error(e?.message || t("suspension.error"));
    }
  };

  if (!data && !failed) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;

  return (
    <div className="w-full">
      {confirmDeleteWs && (
        <DeleteWorkspaceModal
          workspaceName={confirmDeleteWs.name}
          busy={deletingWs}
          onConfirm={(typedName) => handleDeleteWorkspace(confirmDeleteWs, typedName)}
          onCancel={() => setConfirmDeleteWs(null)}
        />
      )}

      {suspendingWs && (
        <SuspendModal
          title={t("suspension.workspaceTitle").replace("{name}", suspendingWs.name)}
          message={t("suspension.workspaceMessage")}
          busy={suspensionBusy}
          onConfirm={(reason) => handleSuspend(suspendingWs, reason)}
          onCancel={() => setSuspendingWs(null)}
        />
      )}

      {editingWsSlug && (
        <Sheet closeLabel={t("common.close")} onClose={() => confirmLeave(() => { setEditingWsSlug(null); fetchData(); })}>
          <WorkspaceSettingsPage workspaceSlugProp={editingWsSlug} onClose={() => { setEditingWsSlug(null); fetchData(); }} />
        </Sheet>
      )}

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-body-bold text-heading">{t("admin.manageWorkspaces")}</h2>
        <Button size="sm" onClick={() => setShowCreateWs(!showCreateWs)}>
          {showCreateWs ? t("workspaces.cancel") : t("workspaces.new")}
        </Button>
      </div>

      {showCreateWs && (
        <Sheet closeLabel={t("common.close")} onClose={() => setShowCreateWs(false)}>
          <h3 className="text-lg font-body-bold text-heading mb-4">{t("workspaces.new")}</h3>
          <form onSubmit={handleCreateWorkspace}>
            <div className="flex gap-4">
              <FormInput label={t("workspaces.name")} required className="flex-1">
                <Input placeholder={t("workspaces.namePlaceholder")} value={wsName} onChange={setWsName} />
              </FormInput>
              <FormInput label={t("workspaces.description")} className="flex-1">
                <Input placeholder={t("workspaces.descriptionPlaceholder")} value={wsDescription} onChange={setWsDescription} />
              </FormInput>
            </div>
            <Button type="submit" size="sm" loading={creatingWs} disabled={!wsName.trim()}>{t("workspaces.create")}</Button>
          </form>
          {opening.dialog}
        </Sheet>
      )}

      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <SearchInput value={list.search} onChange={list.setSearch} placeholder={t("admin.searchWorkspaces")} />
        <div className="sm:w-48">
          <Select
            options={STATUSES}
            label={(s) => t(`admin.workspaceStatus.${s}` as const)}
            value={(s) => s === status}
            onChange={setStatus}
            ariaLabel={t("admin.userStatusFilter")}
          />
        </div>
      </div>

      {failed ? (
        <p className="text-sm text-danger py-6">{t("admin.workspacesLoadError")}</p>
      ) : (
      <>
      <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
        <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
          <thead>
            <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
              {(col) => (
                <ColumnHeader
                  key={col.key}
                  layout={table.headerProps(col.key)}
                  field={col.sortField}
                  sort={list.sort}
                  onSort={toggleSort}
                >
                  {t(col.labelKey)}
                </ColumnHeader>
              )}
            </LayoutHeaderRow>
          </thead>
          <tbody>
            {workspaces.map((ws) => (
              <tr key={ws.id} className="border-b border-border-row">
                {table.columns.map((col) => (
                  <td key={col.key} className="px-4 py-3">
                    {col.key === "name" && (
                      // The description, when there is one, goes under the name instead of a column mostly empty
                      <div className="flex items-center gap-3 min-w-0">
                        <WorkspaceMark ws={ws} />
                        <div className="min-w-0">
                          <p className="text-sm font-body-semibold text-heading truncate flex items-center gap-2">
                            {ws.name}
                            {ws.suspended && <StatusBadge label={t(ws.suspendedWithOwner ? "suspension.badgeWithOwner" : "workspaceSuspended.badge")} color="red" size="xs" />}
                          </p>
                          {ws.suspended && ws.suspendedReason
                            ? <p className={clsx("text-xs text-danger truncate", !table.tableStyle && "max-w-xs")} title={ws.suspendedReason}>{ws.suspendedReason}</p>
                            : ws.description && <p className={clsx("text-xs text-muted truncate", !table.tableStyle && "max-w-xs")}>{ws.description}</p>}
                        </div>
                      </div>
                    )}
                    {col.key === "slug" && (
                      <span className="text-sm text-muted">{ws.slug}</span>
                    )}
                    {col.key === "members" && (
                      <span className="text-sm text-body tabular-nums">{ws.memberCount ?? "—"}</span>
                    )}
                    {col.key === "tickets" && (
                      <span className="text-sm text-body tabular-nums">{ws.ticketCount ?? "—"}</span>
                    )}
                    {col.key === "domain" && (
                      ws.customDomain ? (
                        <span className="text-sm text-muted">
                          {ws.customDomain}
                          {!ws.customDomainVerified && <span className="ml-1.5 text-exs text-amber-700 dark:text-amber-300">({t("admin.domainUnverified")})</span>}
                        </span>
                      ) : <span className="text-sm text-subtle">—</span>
                    )}
                    {col.key === "created" && (
                      <span className="text-sm text-muted whitespace-nowrap">{ws.createdAt ? formatDate(ws.createdAt) : "—"}</span>
                    )}
                    {col.key === "owner" && (
                      <span className="text-sm text-muted">{ws.ownerName || "—"}</span>
                    )}
                  </td>
                ))}
                <td className="px-2 py-3 sticky right-0 bg-surface">
                  <ActionMenu label={t("common.moreActions")} items={[
                    {
                      label: t("workspaces.edit"),
                      onClick: () => setEditingWsSlug(ws.slug),
                    },
                    ws.suspended
                      ? { label: t("suspension.reactivate"), onClick: () => handleReactivate(ws) }
                      : { label: t("suspension.suspend"), onClick: () => setSuspendingWs(ws), danger: true },
                    {
                      label: t("workspaces.delete"),
                      onClick: () => setConfirmDeleteWs(ws),
                      danger: true,
                    },
                  ]} />
                </td>
              </tr>
            ))}
            {workspaces.length === 0 && (
              <tr><td colSpan={table.columns.length + 1}>{list.query || status !== "all"
                ? <p className="text-sm text-muted p-6">{t("admin.workspacesNoMatches")}</p>
                : <EmptyState icon="adminWorkspaces" size="sm" title={t("emptyState.workspaces.title")} />}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {data && <Pagination page={list.page} total={data.total} limit={list.limit} onPageChange={list.setPage} onLimitChange={list.setLimit} noun={t("admin.workspacesNoun")} />}
      </>
      )}

      <AdminDeletedWorkspaces refreshKey={deletedRefresh} onRestored={fetchData} />
    </div>
  );
}
