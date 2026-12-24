import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import useWorkspaceOpening from "@modules/workspace/hooks/useWorkspaceOpening";
import WorkspaceExportSheet from "@modules/workspace/components/WorkspaceExportSheet";
import {
  DeletedWorkspace,
  listDeletedWorkspaces,
  purgeDeletedWorkspace,
  restoreDeletedWorkspace,
} from "@modules/workspace/services/workspace.service";

const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "admin.col.name", hideable: false },
  { key: "slug", labelKey: "admin.col.slug" },
  { key: "deletedBy", labelKey: "workspaceDelete.deletedBy" },
  { key: "purgeAt", labelKey: "workspaceDelete.purgeDate" },
];

interface Props {
  /** Bumped by the page after a deletion, to reload the list. */
  refreshKey: number;
  /** Called after a restore, so the page reloads the live workspaces. */
  onRestored: () => void;
}

/**
 * Every deleted workspace of the installation, waiting to be purged: a system admin can restore
 * it, take a copy, or erase it now instead of on its date.
 */
export default function AdminDeletedWorkspaces({ refreshKey, onRestored }: Props) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [items, setItems] = useState<DeletedWorkspace[]>([]);
  const [purging, setPurging] = useState<DeletedWorkspace | null>(null);
  const opening = useWorkspaceOpening();
  const [exporting, setExporting] = useState<DeletedWorkspace | null>(null);
  const table = useTableLayout("admin.deleted-workspaces", COLUMNS);

  const load = () => {
    listDeletedWorkspaces("all").then(setItems).catch(() => setItems([]));
  };
  useEffect(load, [refreshKey]);

  const restore = async (ws: DeletedWorkspace) => {
    try {
      const restored = await opening.open({ kind: "restore", workspaceId: ws.id, name: ws.name, asAdministrator: true }, (confirmation) =>
        restoreDeletedWorkspace(ws.id, confirmation));
      if (!restored) return;
      toast.success(t("workspaceDelete.restored"));
      load();
      onRestored();
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("workspaceDelete.restoreError"));
    }
  };

  const purge = async (ws: DeletedWorkspace) => {
    try {
      await purgeDeletedWorkspace(ws.id);
      toast.success(t("workspaceDelete.purged"));
      load();
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("workspaceDelete.purgeError"));
    } finally {
      setPurging(null);
    }
  };

  if (items.length === 0) return null;

  return (
    <div className="mt-8">
      {opening.dialog}
      {purging && (
        <ConfirmModal
          title={t("workspaceDelete.purgeTitle")}
          message={t("workspaceDelete.purgeMessage").replace("{name}", purging.name)}
          confirmLabel={t("workspaceDelete.purgeConfirm")}
          danger
          onConfirm={() => purge(purging)}
          onCancel={() => setPurging(null)}
        />
      )}
      {exporting && (
        <WorkspaceExportSheet slug={exporting.slug} deletedId={exporting.id} mode="file" onClose={() => setExporting(null)} />
      )}

      <h3 className="text-base font-body-bold text-heading mb-1">{t("workspaceDelete.adminTitle")}</h3>
      <p className="text-sm text-muted mb-3">{t("workspaceDelete.adminIntro")}</p>
      <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
        <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
          <thead>
            <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
              {(col) => (
                <ColumnHeader key={col.key} layout={table.headerProps(col.key)} className={col.className}>
                  {t(col.labelKey)}
                </ColumnHeader>
              )}
            </LayoutHeaderRow>
          </thead>
          <tbody>
            {items.map((ws) => (
              <tr key={ws.id} className="border-b border-border-row">
                {table.columns.map((col) => (
                  <td key={col.key} className={clsx("px-4 py-3 text-sm", col.key === "name" ? "font-body-semibold text-heading" : "text-muted", col.className)}>
                    {col.key === "name" && ws.name}
                    {col.key === "slug" && ws.slug}
                    {col.key === "deletedBy" && (ws.deletedBy ?? "—")}
                    {col.key === "purgeAt" && (ws.purgeAt ? formatDate(ws.purgeAt) : "—")}
                  </td>
                ))}
                <td className="px-2 py-3">
                  <ActionMenu label={t("common.moreActions")} items={[
                    { label: t("workspaceDelete.restore"), onClick: () => restore(ws) },
                    { label: t("workspaceDelete.export"), onClick: () => setExporting(ws) },
                    { label: t("workspaceDelete.purgeNow"), onClick: () => setPurging(ws), danger: true },
                  ]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
