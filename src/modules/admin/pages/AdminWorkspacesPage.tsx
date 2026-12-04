import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { toast } from "react-toastify";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import useColumnDrag from "@modules/shared/hooks/useColumnDrag";
import SortableTh from "@modules/app/modules/ui/components/SortableTh/SortableTh";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import Card from "@modules/app/modules/ui/components/Card/Card";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import DeleteWorkspaceModal from "@modules/workspace/components/DeleteWorkspaceModal";
import AdminDeletedWorkspaces from "../components/AdminDeletedWorkspaces";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import WorkspaceSettingsPage from "@modules/workspace/pages/WorkspaceSettingsPage";
import useUser from "@modules/user/hooks/useUser";
import {
  Workspace,
  listWorkspaces,
  createWorkspace,
  deleteWorkspace,
} from "@modules/workspace/services/workspace.service";
import useTranslation from "@modules/app/i18n/useTranslation";
import { useLeaveGuard } from "@modules/app/hooks/useUnsavedChanges";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import SuspendModal from "../components/SuspendModal";
import { reactivateWorkspace, suspendWorkspace } from "../services/admin.service";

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

export default function AdminWorkspacesPage() {
  const { user } = useUser();
  const { t } = useTranslation();
  const confirmLeave = useLeaveGuard();
  const formatDate = useFormatDate();

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("DESC");

  const [showCreateWs, setShowCreateWs] = useState(false);
  const [wsName, setWsName] = useState("");
  const [wsDescription, setWsDescription] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);
  const [confirmDeleteWs, setConfirmDeleteWs] = useState<Workspace | null>(null);
  const [deletingWs, setDeletingWs] = useState(false);
  const [deletedRefresh, setDeletedRefresh] = useState(0);
  const [editingWsSlug, setEditingWsSlug] = useState<string | null>(null);
  const [suspendingWs, setSuspendingWs] = useState<Workspace | null>(null);
  const [suspensionBusy, setSuspensionBusy] = useState(false);

  const columns = [
    { key: "name", label: t("admin.col.name"), sortable: true, sortField: "name" },
    { key: "slug", label: t("admin.col.slug"), sortable: true, sortField: "slug" },
    { key: "members", label: t("admin.col.members"), sortable: false, sortField: undefined },
    { key: "tickets", label: t("admin.col.tickets"), sortable: false, sortField: undefined },
    { key: "domain", label: t("admin.col.customDomain"), sortable: false, sortField: undefined },
    { key: "created", label: t("admin.col.created"), sortable: true, sortField: "createdAt" },
    { key: "owner", label: t("admin.col.owner"), sortable: true, sortField: "ownerName" },
  ];

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy(field);
      setSortOrder("ASC");
    }
  };
  const sensors = useSensors(useSensor(PointerSensor));
  const { order, handleDragEnd, reorder } = useColumnDrag(columns.map((c) => c.key));

  const fetchData = async () => {
    setLoading(true);
    try {
      const w = await listWorkspaces({ sortBy, sortOrder });
      setWorkspaces(w);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [sortBy, sortOrder]);

  if (!user?.isSystemAdmin) return <Navigate to="/dashboard" replace />;

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingWs(true);
    try {
      await createWorkspace({ name: wsName, description: wsDescription });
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

  if (loading) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;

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
        </Sheet>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
        <table className="w-full">
          <thead>
            <SortableContext items={order} strategy={horizontalListSortingStrategy}>
            <tr className="border-b border-border-card bg-surface-hover">
              {reorder(columns).map((col) => (
                <SortableTh
                  key={col.key}
                  id={col.key}
                  sortable={col.sortable}
                  onClick={() => col.sortable && col.sortField && toggleSort(col.sortField)}
                >
                  {col.label}
                  {col.sortField && sortBy === col.sortField && (
                    <span className="text-primary">
                      {sortOrder === "ASC" ? "↑" : "↓"}
                    </span>
                  )}
                </SortableTh>
              ))}
              <th className="px-2 py-3 bg-surface-hover sticky right-0 w-10" />
            </tr>
            </SortableContext>
          </thead>
          <tbody>
            {workspaces.map((ws) => (
              <tr key={ws.id} className="border-b border-border-row">
                {reorder(columns).map((col) => (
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
                            ? <p className="text-xs text-danger truncate max-w-xs" title={ws.suspendedReason}>{ws.suspendedReason}</p>
                            : ws.description && <p className="text-xs text-muted truncate max-w-xs">{ws.description}</p>}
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
              <tr><td colSpan={columns.length + 1}><EmptyState icon="adminWorkspaces" size="sm" title={t("emptyState.workspaces.title")} /></td></tr>
            )}
          </tbody>
        </table>
      </div>
      </DndContext>

      <AdminDeletedWorkspaces refreshKey={deletedRefresh} onRestored={fetchData} />
    </div>
  );
}
