import { useState } from "react";
import { Link } from "react-router";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Input from "@modules/app/modules/ui/components/Input/Input";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole, roleBadgeColor } from "@modules/workspace/domain/team-role";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import type { OrganizationMember } from "../services/organization.service";
import { type OrganizationMemberSortKey, type SortOrder, matchesMemberSearch, nextSort, sortOrganizationMembers } from "../domain/organization-sort";

const COLUMNS: (TableColumn & { sortKey: OrganizationMemberSortKey })[] = [
  { key: "name", labelKey: "admin.col.name", sortKey: "name", hideable: false },
  { key: "email", labelKey: "admin.col.email", sortKey: "email" },
  { key: "role", labelKey: "admin.col.role", sortKey: "role" },
];

/** From this many people on, a search box: a customer's organization can have hundreds. */
const SEARCH_FROM = 10;

interface Props {
  workspaceSlug: string;
  members: OrganizationMember[];
  /** Whether the reader may open a person's page. */
  canOpenPeople: boolean;
  /** Takes someone out of the organization; without it, nobody can be removed here. */
  onRemove?: (member: OrganizationMember) => Promise<void>;
}

/**
 * The people of an organization, inside its editor: the same table as the other lists (columns
 * that move, resize, hide and sort), with a search once it grows and a scroll of its own.
 */
export default function OrganizationMembersTable({ workspaceSlug, members, canOpenPeople, onRemove }: Props) {
  const { t, tEnum } = useTranslation();
  const table = useTableLayout("workspace.organization-members", COLUMNS);
  const [sort, setSort] = useState<{ key: OrganizationMemberSortKey | null; order: SortOrder }>({ key: null, order: "ASC" });
  const [search, setSearch] = useState("");
  const [removing, setRemoving] = useState<OrganizationMember | null>(null);
  const [busy, setBusy] = useState(false);

  const visible = sortOrganizationMembers(members.filter((m) => matchesMemberSearch(m, search)), sort.key, sort.order);

  const confirmRemove = async () => {
    if (!removing || !onRemove) return;
    setBusy(true);
    try {
      await onRemove(removing);
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {members.length >= SEARCH_FROM && (
        <div className="mb-2">
          <Input placeholder={t("organizations.searchMembers")} value={search} onChange={setSearch} />
        </div>
      )}
      <div className="bg-surface border border-border-card rounded-lg overflow-auto max-h-80">
        <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
          <thead className="sticky top-0 z-30">
            <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
              {(col) => (
                <ColumnHeader
                  key={col.key}
                  layout={table.headerProps(col.key)}
                  field={col.sortKey}
                  sort={sort.key ? { by: sort.key, order: sort.order === "ASC" ? "asc" : "desc" } : null}
                  onSort={(key) => setSort((current) => nextSort(current, key))}
                >
                  {t(col.labelKey)}
                </ColumnHeader>
              )}
            </LayoutHeaderRow>
          </thead>
          <tbody>
            {visible.map((m) => {
              const name = `${m.firstName} ${m.lastName}`.trim() || m.email;
              return (
                <tr key={m.userId} className="border-b border-border-row last:border-0 hover:bg-surface-hover transition-colors">
                  {table.columns.map((col) => (
                    <td key={col.key} className="px-4 py-2">
                      {col.key === "name" && (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar avatarUrl={m.avatarUrl} userId={m.userId} firstName={m.firstName} lastName={m.lastName} team={isTeamRole(m.role)} size="sm" />
                          {canOpenPeople ? (
                            <Link to={workspacePath(workspaceSlug, `members/${m.userId}`)} className="text-sm font-body-semibold text-heading truncate hover:text-primary hover:underline">
                              {name}
                            </Link>
                          ) : (
                            <span className="text-sm font-body-semibold text-heading truncate">{name}</span>
                          )}
                        </div>
                      )}
                      {col.key === "email" && <span className="text-sm text-muted block truncate" title={m.email}>{m.email}</span>}
                      {col.key === "role" && <StatusBadge label={tEnum("role", m.role)} color={roleBadgeColor(m.role)} size="xs" />}
                    </td>
                  ))}
                  <td className="px-2 py-2 sticky right-0 bg-surface">
                    {onRemove && (
                      <ActionMenu label={t("common.moreActions")} items={[
                        { label: t("organizations.removeMember"), onClick: () => setRemoving(m), danger: true },
                      ]} />
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={table.columns.length + 1} className="px-4 py-4 text-center text-xs text-muted">{t("organizations.noMembersFound")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {removing && (
        <ConfirmModal
          title={t("organizations.removeMember")}
          message={t("organizations.removeMemberConfirm").replace("{name}", `${removing.firstName} ${removing.lastName}`.trim() || removing.email)}
          confirmLabel={t("organizations.removeMember")}
          danger
          busy={busy}
          onConfirm={confirmRemove}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
