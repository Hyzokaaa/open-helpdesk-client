import OrganizationSheet from "../components/OrganizationSheet";
import { useEffect, useState } from "react";
import clsx from "clsx";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import { type OrganizationSortKey, type SortOrder, nextSort, sortOrganizations } from "../domain/organization-sort";

import { toast } from "react-toastify";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Button from "@modules/app/modules/ui/components/Button/Button";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import BrandLogo from "@modules/app/components/BrandLogo";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import { type Organization, listOrganizations, deleteOrganization } from "../services/organization.service";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
/** The list's columns, in their usual order; each can be moved, resized or hidden, like the ticket list's. */
const ORGANIZATION_COLUMNS: (TableColumn & { numeric?: boolean; sortKey?: OrganizationSortKey })[] = [
  { key: "name", labelKey: "organizations.name", sortKey: "name", hideable: false },
  { key: "domains", labelKey: "organizations.domains", className: "hidden md:table-cell" },
  { key: "members", labelKey: "organizations.members", className: "hidden sm:table-cell", numeric: true, sortKey: "members" },
  { key: "openTickets", labelKey: "organizations.openTickets", numeric: true, sortKey: "openTickets" },
  { key: "totalTickets", labelKey: "organizations.totalTickets", className: "hidden sm:table-cell", numeric: true, sortKey: "totalTickets" },
];

export default function WorkspaceOrganizationsPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { can } = usePermissions(workspaceSlug);
  const { t } = useTranslation();
  const table = useTableLayout("workspace.organizations", ORGANIZATION_COLUMNS);
  // Until a column is clicked the list keeps the server's order
  const [sort, setSort] = useState<{ key: OrganizationSortKey | null; order: SortOrder }>({ key: null, order: "ASC" });

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // The form: null = closed; without an organization it creates one; `focusReference` opens it on that field
  const [sheet, setSheet] = useState<{ organization: Organization | null; focusReference?: boolean } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const canManage = can(P.ORGANIZATION_MANAGE);

  const fetchOrganizations = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listOrganizations(workspaceSlug)
      .then(setOrganizations)
      .catch(() => toast.error(t("common.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchOrganizations();
  }, [workspaceSlug]);

  // After a change in the form: the list again, without the spinner taking its place
  const refreshOrganizations = () => {
    if (workspaceSlug) listOrganizations(workspaceSlug).then(setOrganizations).catch(() => {});
  };

  const openCreate = () => setSheet({ organization: null });
  const openEdit = (org: Organization, focus?: "reference") => setSheet({ organization: org, focusReference: focus === "reference" });

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteOrganization(workspaceSlug, deleteId);
      setDeleteId(null);
      fetchOrganizations();
      toast.success(t("organizations.deleted"));
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  const query = search.toLowerCase();
  const visibleOrganizations = sortOrganizations(organizations.filter((o) =>
    !query || o.name.toLowerCase().includes(query) || o.domains.some((d) => d.includes(query))
    || !!o.reference?.toLowerCase().includes(query)), sort.key, sort.order);

  return (
    <div className="w-full">
      {loading ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : (
        <>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-body-bold text-heading">
            {t("organizations.title")} ({organizations.length})
          </h2>
          {canManage && (
            <Button size="sm" onClick={openCreate}>
              {t("organizations.new")}
            </Button>
          )}
        </div>
        {organizations.length > 5 && (
          <div className="mb-4">
            <Input placeholder={t("organizations.search")} value={search} onChange={setSearch} />
          </div>
        )}
        {organizations.length === 0 ? (
          <EmptyState
            bordered
            icon="organizations"
            title={t("emptyState.organizations.title")}
            description={t("organizations.emptyDescription")}
            action={canManage && <Button size="sm" onClick={openCreate}>{t("organizations.new")}</Button>}
          />
        ) : visibleOrganizations.length === 0 ? (
          <EmptyState
            bordered
            variant="no-results"
            icon="organizations"
            title={t("emptyState.organizations.noResults")}
            action={<Button size="sm" color="light" onClick={() => setSearch("")}>{t("emptyState.clearFilters")}</Button>}
          />
        ) : (
        <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
          <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
            <thead>
              <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)} before={<th className="px-4 py-3 w-10" />}>
                {(col) => (
                  <ColumnHeader
                    key={col.key}
                    layout={table.headerProps(col.key)}
                    field={col.sortKey}
                    sort={sort.key ? { by: sort.key, order: sort.order === "ASC" ? "asc" : "desc" } : null}
                    onSort={(key) => setSort((current) => nextSort(current, key))}
                    align={col.numeric ? "right" : "left"}
                    className={col.className}
                  >
                    {t(col.labelKey)}
                  </ColumnHeader>
                )}
              </LayoutHeaderRow>
            </thead>
            <tbody>
              {visibleOrganizations.map((org) => (
                <tr key={org.id} className="border-b border-border-row last:border-0 hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-2.5">
                    {org.icon ? (
                      <img src={org.icon} alt="" className="w-7 h-7 max-w-none shrink-0 object-contain rounded" />
                    ) : org.logo ? (
                      <BrandLogo src={org.logo} size="sm" />
                    ) : (
                      <div className="w-7 h-7 rounded bg-surface-hover flex items-center justify-center text-xs font-body-bold text-muted">
                        {org.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </td>
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-2.5", col.className, col.numeric && "text-right")}>
                      {col.key === "name" && (
                        <>
                        <span className="text-sm font-body-medium text-heading">{org.name}</span>
                        {org.reference && (
                          <span className="ml-2 align-middle font-mono text-xs text-heading bg-surface-hover px-1.5 py-0.5 rounded">{org.reference}</span>
                        )}
                        {org.needsReference && (
                          // The workspace's references carry the organization: without a code its tickets go without it
                          canManage ? (
                            <button type="button" onClick={() => openEdit(org, "reference")} title={t("organizations.noReferenceHint")}
                              className="ml-2 align-middle text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 px-1.5 py-0.5 rounded cursor-pointer hover:underline">
                              {t("organizations.noReference")}
                            </button>
                          ) : (
                            <span title={t("organizations.noReferenceHint")} className="ml-2 align-middle text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 px-1.5 py-0.5 rounded">
                              {t("organizations.noReference")}
                            </span>
                          )
                        )}
                        {org.description && (
                          <p className={clsx("text-xs text-muted truncate", !table.tableStyle && "max-w-xs")}>{org.description}</p>
                        )}
                        </>
                      )}
                      {col.key === "domains" && (org.domains.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {org.domains.map((d) => (
                            <span key={d} className="text-xs bg-surface-hover text-heading px-2 py-0.5 rounded">{d}</span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      ))}
                      {col.key === "members" && <span className="text-xs text-muted">{org.memberCount ?? 0}</span>}
                      {col.key === "openTickets" && <span className="text-xs text-muted">{org.tickets ? org.tickets.open : "—"}</span>}
                      {col.key === "totalTickets" && <span className="text-xs text-muted">{org.tickets ? org.tickets.total : "—"}</span>}
                    </td>
                  ))}
                  <td className="px-2 py-2.5 text-right">
                    {canManage && (
                      <ActionMenu label={t("common.moreActions")} items={[
                        { label: t("common.edit"), onClick: () => openEdit(org) },
                        { label: t("common.delete"), onClick: () => setDeleteId(org.id), danger: true },
                      ]} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </>
      )}

      {sheet && workspaceSlug && (
        <OrganizationSheet
          workspaceSlug={workspaceSlug}
          organization={sheet.organization}
          focusReference={sheet.focusReference}
          canManage={canManage}
          canOpenPeople={can(P.WORKSPACE_MEMBERS_VIEW)}
          onClose={() => setSheet(null)}
          onSaved={refreshOrganizations}
        />
      )}

      {deleteId && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("organizations.confirmDelete")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}

    </div>
  );
}
