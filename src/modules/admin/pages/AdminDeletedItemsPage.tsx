import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";
import { Link } from "react-router";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import { DEFAULT_PAGE_SIZE } from "@modules/app/domain/core/pagination";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import type { Workspace } from "@modules/workspace/services/workspace.service";
import LookupField from "@modules/app/modules/ui/components/LookupField/LookupField";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import { listWorkspaceDirectory } from "../services/admin.service";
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

/** The table's columns, the same for every kind of item. */
const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "admin.col.name", hideable: false },
  { key: "workspace", labelKey: "deletedItems.col.workspace" },
  { key: "deletedAt", labelKey: "workspaceDelete.deletedOn", className: "whitespace-nowrap" },
  { key: "deletedBy", labelKey: "deletedItems.col.deletedBy" },
];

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
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const workspaceId = workspace?.id ?? "";
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [data, setData] = useState<DeletedItemsPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState<DeletedItem | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const table = useTableLayout("admin.deleted-items", COLUMNS);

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
            {/* Typed rather than listed: an installation can have thousands of workspaces */}
            <LookupField
              className="sm:w-64"
              value={workspace}
              onChange={(w) => { setWorkspace(w); setPage(1); }}
              search={(q) => listWorkspaceDirectory({ q, page: 1, limit: 10 }).then((p) => p.items)}
              getId={(w) => w.id}
              getLabel={(w) => w.name}
              renderOption={(w) => (
                <span className="block min-w-0">
                  <span className="block text-sm text-body truncate">{w.name}</span>
                  <span className="block text-exs text-muted truncate">{w.slug}</span>
                </span>
              )}
              placeholder={t("deletedItems.allWorkspacesSearch")}
              ariaLabel={t("deletedItems.workspaceFilter")}
            />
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
                    {data.items.map((item) => (
                      <tr key={item.id} className="border-b border-border-row last:border-b-0">
                        {table.columns.map((col) => (
                          <td key={col.key} className={clsx("px-4 py-3 text-sm", col.key !== "name" && "text-muted", col.className)}>
                            {col.key === "name" && (
                              <>
                                {item.reference && <span className="text-muted font-mono text-xs mr-2">{item.reference}</span>}
                                <span className="font-body-semibold text-heading">{item.name}</span>
                              </>
                            )}
                            {col.key === "workspace" && item.workspace.name}
                            {col.key === "deletedAt" && formatDate(item.deletedAt)}
                            {col.key === "deletedBy" && (personName(item.deletedBy) ?? "—")}
                          </td>
                        ))}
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
