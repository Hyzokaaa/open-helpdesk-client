import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";
import { Link } from "react-router";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import { DEFAULT_PAGE_SIZE } from "@modules/app/domain/core/pagination";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { listWorkspaces, Workspace } from "@modules/workspace/services/workspace.service";
import DeletedWorkspacesPage from "@modules/workspace/pages/DeletedWorkspacesPage";
import DeletedTicketSheet from "../components/DeletedTicketSheet";
import {
  DELETED_ITEM_KINDS,
  DeletedItem,
  DeletedItemKind,
  DeletedItemsPage,
  personName,
  listDeletedItems,
  restoreDeletedItem,
} from "../services/deleted-items.service";

type Tab = DeletedItemKind | "workspace";
const TABS: Tab[] = [...DELETED_ITEM_KINDS, "workspace"];

/**
 * Everything deleted that can still come back, from every workspace: system administrators read it
 * (a ticket whole, with its conversation) and restore it.
 */
export default function AdminDeletedItemsPage() {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [tab, setTab] = useState<Tab>("ticket");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [workspaceId, setWorkspaceId] = useState<string>("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [data, setData] = useState<DeletedItemsPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState<DeletedItem | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    listWorkspaces({ sortBy: "name", sortOrder: "ASC" }).then(setWorkspaces).catch(() => setWorkspaces([]));
  }, []);

  // Typing waits a moment before it asks the server
  useEffect(() => {
    const id = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const load = useCallback(() => {
    if (tab === "workspace") return;
    let current = true;
    setFailed(false);
    listDeletedItems({ kind: tab, workspaceId: workspaceId || undefined, search: query || undefined, page, limit })
      .then((result) => {
        if (!current) return;
        // The last one of a later page restored: show the page before instead of an empty one
        if (result.items.length === 0 && result.total > 0 && page > 1) setPage(Math.ceil(result.total / limit));
        else setData(result);
      })
      .catch(() => { if (current) { setData(null); setFailed(true); } });
    // An answer that arrives after the tab, filters or page changed is not shown
    return () => { current = false; };
  }, [tab, workspaceId, query, page, limit]);
  useEffect(load, [load]);

  const select = (next: Tab) => {
    if (next === tab) return;
    setTab(next);
    setData(null);
    setPage(1);
  };

  const restore = async () => {
    if (!confirming) return;
    setRestoring(true);
    try {
      await restoreDeletedItem(confirming.kind, confirming.id);
      toast.success(t("deletedItems.restored"));
      setConfirming(null);
      setViewing(null);
      load();
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("deletedItems.restoreError"));
    } finally {
      setRestoring(false);
    }
  };

  const workspaceOptions = useMemo(() => [null, ...workspaces], [workspaces]);
  const th = "px-4 py-3 text-left text-xs font-body-semibold text-subtle uppercase";

  return (
    <div className="w-full">
      <div className="mb-4">
        <h2 className="text-lg font-body-bold text-heading">{t("deletedItems.title")}</h2>
        <p className="text-sm text-muted mt-1">
          {t("deletedItems.intro")}{" "}
          <Link to="/dashboard/admin/settings/deleted-items" className="text-primary hover:underline">{t("deletedItems.retentionLink")}</Link>
        </p>
      </div>

      <div role="tablist" aria-label={t("deletedItems.title")} className="flex gap-x-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-border-card mb-4">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`deleted-tab-${k}`}
            aria-controls="deleted-panel"
            aria-selected={k === tab}
            onClick={() => select(k)}
            className={clsx(
              "whitespace-nowrap px-3 pt-1 pb-2 text-sm -mb-px border-b-2 cursor-pointer transition-colors rounded-t outline-none focus-visible:ring-2 focus-visible:ring-primary",
              k === tab ? "border-primary text-heading font-body-semibold" : "border-transparent text-muted hover:text-body",
            )}
          >
            {t(`deletedItems.tab.${k}` as const)}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="deleted-panel" aria-labelledby={`deleted-tab-${tab}`}>
      {tab === "workspace" ? (
        <DeletedWorkspacesPage scope="all" embedded />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-2 mb-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(tab === "ticket" || tab === "organization" ? "deletedItems.searchWithReference" : "deletedItems.search")}
              aria-label={t("deletedItems.search")}
              className={inputClass({ size: "sm", full: false, extra: "w-full sm:max-w-xs" })}
            />
            <div className="sm:w-64">
              <Select
                options={workspaceOptions}
                label={(w) => (w ? w.name : t("deletedItems.allWorkspaces"))}
                value={(w) => (w?.id ?? "") === workspaceId}
                onChange={(w) => { setWorkspaceId(w?.id ?? ""); setPage(1); }}
                searchable
                ariaLabel={t("deletedItems.workspaceFilter")}
              />
            </div>
          </div>

          {failed ? (
            <p className="text-sm text-danger py-6">{t("deletedItems.loadError")}</p>
          ) : data === null ? (
            <div className="flex justify-center py-12"><Spinner width={24} /></div>
          ) : data.items.length === 0 ? (
            <EmptyState
              bordered
              icon="deletedWorkspaces"
              title={t(query || workspaceId ? "deletedItems.noMatches" : "deletedItems.empty")}
              description={t("deletedItems.emptyHint")}
            />
          ) : (
            <>
              <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border-card bg-surface-hover">
                      <th className={th}>{t("admin.col.name")}</th>
                      <th className={th}>{t("deletedItems.col.workspace")}</th>
                      <th className={th}>{t("workspaceDelete.deletedOn")}</th>
                      <th className={th}>{t("deletedItems.col.deletedBy")}</th>
                      <th className="px-4 py-3 w-px"><span className="sr-only">{t("admin.col.actions")}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => (
                      <tr key={item.id} className="border-b border-border-row last:border-b-0">
                        <td className="px-4 py-3 text-sm">
                          {item.reference && <span className="text-muted font-mono text-xs mr-2">{item.reference}</span>}
                          <span className="font-body-semibold text-heading">{item.name}</span>
                        </td>
                        <td className="px-4 py-3 text-sm text-muted">{item.workspace.name}</td>
                        <td className="px-4 py-3 text-sm text-muted whitespace-nowrap">{formatDate(item.deletedAt)}</td>
                        <td className="px-4 py-3 text-sm text-muted">{personName(item.deletedBy) ?? "—"}</td>
                        <td className="px-4 py-3"><div className="flex justify-end gap-2">
                          {item.kind === "ticket" && (
                            <Button size="xs" color="light" onClick={() => setViewing(item.id)}>
                              {t("deletedItems.view")}
                            </Button>
                          )}
                          <Button size="xs" onClick={() => setConfirming(item)}>
                            {t("workspaceDelete.restore")}
                          </Button>
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                total={data.total}
                limit={limit}
                onPageChange={setPage}
                onLimitChange={(l) => { setLimit(l); setPage(1); }}
                noun={t("deletedItems.noun")}
              />
            </>
          )}
        </>
      )}
      </div>

      {viewing && (
        <DeletedTicketSheet
          ticketId={viewing}
          onClose={() => setViewing(null)}
          onRestore={(ticket) => setConfirming({
            kind: "ticket",
            id: ticket.id,
            name: ticket.name,
            reference: ticket.reference,
            deletedAt: ticket.deletedAt,
            deletedBy: ticket.deletedBy,
            workspace: ticket.workspace,
          })}
        />
      )}

      {confirming && (
        <ConfirmModal
          title={t("deletedItems.confirmTitle")}
          message={t(`deletedItems.confirm.${confirming.kind}` as const)
            .replace("{name}", confirming.reference ? `${confirming.reference} ${confirming.name}` : confirming.name)
            .replace("{workspace}", confirming.workspace.name)}
          confirmLabel={t("workspaceDelete.restore")}
          busy={restoring}
          onConfirm={restore}
          onCancel={() => setConfirming(null)}
        />
      )}
    </div>
  );
}
