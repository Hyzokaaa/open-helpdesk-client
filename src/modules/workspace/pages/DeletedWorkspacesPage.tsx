import { useEffect, useState } from "react";
import clsx from "clsx";
import { toast } from "react-toastify";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { DeletedWorkspace, listDeletedWorkspaces, restoreDeletedWorkspace } from "../services/workspace.service";
import WorkspaceOpeningGate from "../components/WorkspaceOpeningGate";
import useWorkspaceOpening from "../hooks/useWorkspaceOpening";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";

/** The table's columns; `className` goes on the cells. */
const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "admin.col.name", hideable: false, className: "font-body-semibold text-heading" },
  { key: "slug", labelKey: "admin.col.slug", className: "text-muted" },
  { key: "deletedAt", labelKey: "workspaceDelete.deletedOn", className: "text-muted" },
  { key: "purgeAt", labelKey: "workspaceDelete.purgeDate", className: "text-muted" },
];

/**
 * The workspaces the user owns that were deleted and can still be restored, each with the day it
 * will be erased for good. With `scope="all"` (system admins), every deleted workspace; `embedded`
 * leaves the heading to the page around it.
 */
export default function DeletedWorkspacesPage({ scope, embedded = false }: { scope?: "all"; embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const table = useTableLayout("workspace.deleted-workspaces", COLUMNS);
  const [items, setItems] = useState<DeletedWorkspace[] | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const opening = useWorkspaceOpening();

  const load = () => {
    listDeletedWorkspaces(scope).then(setItems).catch(() => setItems([]));
  };
  useEffect(load, [scope]);

  const restore = async (ws: DeletedWorkspace) => {
    setRestoring(ws.id);
    try {
      const restored = await opening.open({ kind: "restore", workspaceId: ws.id, name: ws.name, asAdministrator: scope === "all" }, (confirmation) =>
        restoreDeletedWorkspace(ws.id, confirmation));
      if (!restored) {
        setRestoring(null);
        return;
      }
      toast.success(t("workspaceDelete.restored"));
      // A full load, so the workspace is back in every list of the app
      window.location.assign(workspacePath(restored.slug));
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("workspaceDelete.restoreError"));
      setRestoring(null);
    }
  };

  // The same shape as the other lists (canned responses, organisations…): a heading with the count and a full-width table
  return (
    <div className="w-full">
      {opening.dialog}
      <div className={embedded ? "sr-only" : "mb-4"}>
        <h2 className="text-lg font-body-bold text-heading">
          {t("workspaceDelete.listTitle")}{items && items.length > 0 ? ` (${items.length})` : ""}
        </h2>
        <p className="text-sm text-muted mt-1">{t("workspaceDelete.listIntro")}</p>
      </div>
      {/* Why none can be restored for now, said before trying */}
      {scope !== "all" && !!items?.length && <WorkspaceOpeningGate />}
      {items === null ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : items.length === 0 ? (
        <EmptyState bordered icon="deletedWorkspaces" title={t("emptyState.deletedWorkspaces.title")} description={t("emptyState.deletedWorkspaces.description")} />
      ) : (
        <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
          <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
            <thead>
              <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                {(col) => (
                  <ColumnHeader key={col.key} layout={table.headerProps(col.key)}>
                    {t(col.labelKey)}
                  </ColumnHeader>
                )}
              </LayoutHeaderRow>
            </thead>
            <tbody>
              {items.map((ws) => (
                <tr key={ws.id} className="border-b border-border-row last:border-b-0">
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-3 text-sm", col.className)}>
                      {col.key === "name" && ws.name}
                      {col.key === "slug" && ws.slug}
                      {col.key === "deletedAt" && (ws.deletedAt ? formatDate(ws.deletedAt) : "—")}
                      {col.key === "purgeAt" && (ws.purgeAt ? formatDate(ws.purgeAt) : "—")}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right">
                    <Button size="xs" loading={restoring === ws.id} disabled={!!restoring} onClick={() => restore(ws)}>
                      {t("workspaceDelete.restore")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
