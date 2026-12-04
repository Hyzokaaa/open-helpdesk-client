import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { DeletedWorkspace, listDeletedWorkspaces, restoreDeletedWorkspace } from "../services/workspace.service";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";

/**
 * The workspaces the user owns that were deleted and can still be restored, each with the day it
 * will be erased for good. With `scope="all"` (system admins), every deleted workspace; `embedded`
 * leaves the heading to the page around it.
 */
export default function DeletedWorkspacesPage({ scope, embedded = false }: { scope?: "all"; embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [items, setItems] = useState<DeletedWorkspace[] | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);

  const load = () => {
    listDeletedWorkspaces(scope).then(setItems).catch(() => setItems([]));
  };
  useEffect(load, [scope]);

  const restore = async (ws: DeletedWorkspace) => {
    setRestoring(ws.id);
    try {
      const restored = await restoreDeletedWorkspace(ws.id);
      toast.success(t("workspaceDelete.restored"));
      // A full load, so the workspace is back in every list of the app
      window.location.assign(`/dashboard/workspaces/${restored.slug}`);
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("workspaceDelete.restoreError"));
      setRestoring(null);
    }
  };

  const th = "px-4 py-3 text-left text-xs font-body-semibold text-subtle uppercase";

  // The same shape as the other lists (canned responses, organisations…): a heading with the count and a full-width table
  return (
    <div className="w-full">
      <div className={embedded ? "sr-only" : "mb-4"}>
        <h2 className="text-lg font-body-bold text-heading">
          {t("workspaceDelete.listTitle")}{items && items.length > 0 ? ` (${items.length})` : ""}
        </h2>
        <p className="text-sm text-muted mt-1">{t("workspaceDelete.listIntro")}</p>
      </div>
      {items === null ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : items.length === 0 ? (
        <EmptyState bordered icon="deletedWorkspaces" title={t("emptyState.deletedWorkspaces.title")} description={t("emptyState.deletedWorkspaces.description")} />
      ) : (
        <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border-card bg-surface-hover">
                <th className={th}>{t("admin.col.name")}</th>
                <th className={th}>{t("admin.col.slug")}</th>
                <th className={th}>{t("workspaceDelete.deletedOn")}</th>
                <th className={th}>{t("workspaceDelete.purgeDate")}</th>
                <th className="px-4 py-3 w-px" />
              </tr>
            </thead>
            <tbody>
              {items.map((ws) => (
                <tr key={ws.id} className="border-b border-border-row last:border-b-0">
                  <td className="px-4 py-3 text-sm font-body-semibold text-heading">{ws.name}</td>
                  <td className="px-4 py-3 text-sm text-muted">{ws.slug}</td>
                  <td className="px-4 py-3 text-sm text-muted">{ws.deletedAt ? formatDate(ws.deletedAt) : "—"}</td>
                  <td className="px-4 py-3 text-sm text-muted">{ws.purgeAt ? formatDate(ws.purgeAt) : "—"}</td>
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
