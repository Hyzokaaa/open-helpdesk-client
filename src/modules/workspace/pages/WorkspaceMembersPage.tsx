import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import clsx from "clsx";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import InviteSheet from "../components/InviteSheet";
import AddMemberSheet from "../components/AddMemberSheet";
import ImportMembersSheet from "../components/ImportMembersSheet";
import NotMemberCard from "../components/NotMemberCard";
import { notifyMembershipChanged, useMembershipChanged } from "../domain/membership-events";
import {
  StaffStatus,
  WorkspacePeoplePage,
  listStaffPage,
  removeMember,
} from "../services/workspace.service";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useListQuery from "@modules/app/hooks/useListQuery";
import useFormatDay from "@modules/app/hooks/useFormatDay";
import useUser from "@modules/user/hooks/useUser";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import { joinedMemberIds } from "@modules/workspace/domain/members-joined";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
type StaffSortField = "name" | "email" | "role" | "joinedAt";
const STAFF_SORT_FIELDS: readonly StaffSortField[] = ["name", "email", "role", "joinedAt"];
const ROLES = ["", "admin", "supervisor", "agent"];
const STATUSES: StaffStatus[] = ["all", "active", "suspended"];

/** The table's columns, each sorting by its own field; `className` goes on the header and the cells. */
const COLUMNS: (TableColumn & { key: StaffSortField })[] = [
  { key: "name", labelKey: "admin.col.name", hideable: false, className: "sm:w-[200px]" },
  // On a phone the email goes under the name, so the columns left keep their room
  { key: "email", labelKey: "admin.col.email", className: "hidden sm:table-cell" },
  { key: "role", labelKey: "admin.col.role", className: "w-[110px]" },
  { key: "joinedAt", labelKey: "members.colJoined", className: "hidden md:table-cell w-[120px]" },
];

export default function WorkspaceMembersPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { user } = useUser();
  const { can } = usePermissions(workspaceSlug);
  const navigate = useNavigate();
  const { t, tEnum } = useTranslation();
  const formatDay = useFormatDay();
  const table = useTableLayout("workspace.members", COLUMNS);
  const [data, setData] = useState<WorkspacePeoplePage | null>(null);
  const [failed, setFailed] = useState(false);
  const members = data?.items ?? [];
  const [showAdd, setShowAdd] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [removeMemberId, setRemoveMemberId] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Opened from a "new team member" notice: those who joined are marked, and the first is brought into view
  const [searchParams, setSearchParams] = useSearchParams();
  const joined = useMemo(() => joinedMemberIds(searchParams), [searchParams]);
  // Those who just joined are the newest: that order brings them to the first page
  const list = useListQuery<StaffSortField>({
    storageKey: "workspace-members-page-size",
    fields: STAFF_SORT_FIELDS,
    defaultSort: joined.size > 0 ? { by: "joinedAt", order: "desc" } : { by: "name", order: "asc" },
  });
  const role = ROLES.includes(searchParams.get("role") ?? "") ? searchParams.get("role") ?? "" : "";
  const status = (STATUSES as string[]).includes(searchParams.get("status") ?? "") ? (searchParams.get("status") as StaffStatus) : "all";
  const setFilter = (key: "role" | "status", value: string) =>
    setSearchParams((prev) => {
      const out = new URLSearchParams(prev);
      if (!value || value === "all") out.delete(key);
      else out.set(key, value);
      out.delete("page");
      return out;
    });
  const filtered = !!list.query || !!role || status !== "all";
  const firstJoinedRef = useRef<HTMLTableRowElement>(null);
  const firstJoinedId = members.find((m) => joined.has(m.userId))?.userId;
  useEffect(() => { firstJoinedRef.current?.scrollIntoView({ block: "center" }); }, [firstJoinedId]);

  const fetchMembers = useCallback(async () => {
    if (!workspaceSlug) return;
    setFailed(false);
    try {
      const page = await listStaffPage(workspaceSlug, { q: list.query || undefined, role, status, sort: list.sort.by, order: list.sort.order, page: list.page, limit: list.limit });
      // The last one of a later page removed or filtered out: show the page before
      if (page.items.length === 0 && page.total > 0 && list.page > 1) list.setPage(Math.ceil(page.total / list.limit));
      else setData(page);
    } catch {
      setFailed(true);
      toast.error(t("members.loadError"));
    }
  }, [workspaceSlug, list.query, role, status, list.sort.by, list.sort.order, list.page, list.limit]);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);
  const sortBy = (field: StaffSortField) => list.sortBy(field, field === "joinedAt" ? "desc" : "asc");
  useMembershipChanged(workspaceSlug, fetchMembers);

  const canManageMembers = can(P.WORKSPACE_MEMBERS_MANAGE);

  const handleRemove = async () => {
    if (!workspaceSlug || !removeMemberId) return;
    try {
      await removeMember(workspaceSlug, removeMemberId);
      setRemoveMemberId(null);
      // Leaving yourself changes your permissions and brings back the not-a-member notices
      if (removeMemberId === user?.id) notifyMembershipChanged(workspaceSlug);
      else fetchMembers();
      toast.success(t("members.removed"));
    } catch {
      toast.error(t("members.removeError"));
    }
  };

  const roleColor = (r: string) => {
    if (r === "admin") return "primary" as const;
    if (r === "agent") return "blue" as const;
    return "gray" as const;
  };

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 ref={titleRef} tabIndex={-1} className="text-lg font-body-bold text-heading outline-none">{t("sidebar.members")}</h2>
        <div className="flex gap-2">
          {canManageMembers && (
            <Button size="sm" color="light" onClick={() => setShowImport(true)}>
              {t("import.title")}
            </Button>
          )}
          {canManageMembers && user?.isSystemAdmin && (
            <Button size="sm" color="light" onClick={() => setShowAdd(!showAdd)}>
              {showAdd ? t("members.cancel") : t("members.add")}
            </Button>
          )}
          {can(P.WORKSPACE_INVITATIONS_MANAGE) && (
            <Button size="sm" onClick={() => setShowInvite(true)}>
              {t("invitations.invite")}
            </Button>
          )}
        </div>
      </div>

      <NotMemberCard workspaceSlug={workspaceSlug} onJoined={() => titleRef.current?.focus()} />

      {showAdd && workspaceSlug && (
        <AddMemberSheet
          workspaceSlug={workspaceSlug}
          onClose={() => setShowAdd(false)}
          onAdded={fetchMembers}
        />
      )}

      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <SearchInput value={list.search} onChange={list.setSearch} placeholder={t("admin.searchUsers")} />
        <div className="sm:w-44">
          <Select
            options={ROLES}
            label={(r) => (r ? tEnum("role", r) : t("members.allRoles"))}
            value={(r) => r === role}
            onChange={(r) => setFilter("role", r)}
            ariaLabel={t("members.roleFilter")}
          />
        </div>
        <div className="sm:w-40">
          <Select
            options={STATUSES}
            label={(s) => t(`members.status.${s}` as const)}
            value={(s) => s === status}
            onChange={(s) => setFilter("status", s)}
            ariaLabel={t("members.statusFilter")}
          />
        </div>
      </div>

      {!data && !failed ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : failed ? (
        <p className="text-sm text-danger py-6">{t("members.loadError")}</p>
      ) : members.length === 0 && !filtered ? (
        <EmptyState bordered icon="members" title={t("emptyState.members.title")} description={t("emptyState.members.description")} />
      ) : (
        <>
        <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
          <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full table-fixed", table.tableClassName)}>
            <thead>
              <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                {(col) => (
                  <ColumnHeader key={col.key} layout={table.headerProps(col.key)} field={col.key} sort={list.sort} onSort={sortBy} className={col.className}>
                    {t(col.labelKey)}
                  </ColumnHeader>
                )}
              </LayoutHeaderRow>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr
                  key={m.id}
                  ref={m.userId === firstJoinedId ? firstJoinedRef : undefined}
                  className={clsx("border-b border-border-row", joined.has(m.userId) && "bg-surface-active")}
                >
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-3", col.className, col.key === "name" && !table.tableStyle && "sm:max-w-[200px]")}>
                      {col.key === "name" && (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar avatarUrl={m.avatarUrl} userId={m.userId} firstName={m.firstName} lastName={m.lastName} team={isTeamRole(m.role)} size="sm" />
                          <div className="min-w-0">
                            {canManageMembers ? (
                              <a
                                href={workspacePath(workspaceSlug, `members/${m.userId}`)}
                                onClick={(e) => { if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); navigate(workspacePath(workspaceSlug, `members/${m.userId}`)); }}
                                className="text-sm font-body-semibold text-heading block truncate hover:text-primary hover:underline"
                              >
                                {m.firstName} {m.lastName}
                              </a>
                            ) : (
                              <span className="text-sm font-body-semibold text-heading block truncate">{m.firstName} {m.lastName}</span>
                            )}
                            <span className="sm:hidden text-exs text-muted block truncate" title={m.email}>{m.email}</span>
                            {joined.has(m.userId) && <span className="text-exs text-primary block">{t("members.justJoined")}</span>}
                          </div>
                        </div>
                      )}
                      {col.key === "email" && <span className="text-sm text-muted block truncate" title={m.email}>{m.email}</span>}
                      {col.key === "role" && (
                        <span className="inline-flex flex-wrap gap-1">
                          <StatusBadge label={tEnum("role", m.role)} color={roleColor(m.role)} size="xs" />
                          {m.suspended && <StatusBadge label={t("person.suspended")} color="red" size="xs" />}
                        </span>
                      )}
                      {col.key === "joinedAt" && <span className="text-sm text-muted whitespace-nowrap">{m.joinedAt ? formatDay(m.joinedAt) : "—"}</span>}
                    </td>
                  ))}
                  <td className="px-2 py-3">
                    {(canManageMembers || can(P.REPORT_VIEW)) && (
                      <ActionMenu label={t("common.moreActions")} items={[
                        ...(canManageMembers ? [{ label: t("memberEdit.edit"), onClick: () => navigate(workspacePath(workspaceSlug, `members/${m.userId}`)) }] : []),
                        ...(can(P.REPORT_VIEW) ? [{
                          label: t("members.viewStats"),
                          onClick: () => navigate(workspacePath(workspaceSlug, `stats/${m.userId}`)),
                        }] : []),
                        ...(canManageMembers ? [{
                          label: t("members.remove"),
                          onClick: () => setRemoveMemberId(m.userId),
                          danger: true,
                        }] : []),
                      ]} />
                    )}
                  </td>
                </tr>
              ))}
              {members.length === 0 && (
                <tr><td colSpan={table.columns.length + 1}><p className="text-sm text-muted p-6">{t("admin.usersNoMatches")}</p></td></tr>
              )}
            </tbody>
          </table>
        </div>
        {data && <Pagination page={list.page} total={data.total} limit={list.limit} onPageChange={list.setPage} onLimitChange={list.setLimit} noun={t("members.noun")} />}
        </>
      )}

      {removeMemberId && (
        <ConfirmModal
          title={t("members.remove")}
          message={t("common.confirmDeleteMessage")}
          confirmLabel={t("members.remove")}
          danger
          onConfirm={handleRemove}
          onCancel={() => setRemoveMemberId(null)}
        />
      )}
      {showInvite && workspaceSlug && (
        <InviteSheet
          workspaceSlug={workspaceSlug}
          onClose={() => setShowInvite(false)}
          // What was just invited shows on the invitations page, not here
          onSent={() => navigate(workspacePath(workspaceSlug, `invitations`))}
        />
      )}
      {showImport && workspaceSlug && (
        <ImportMembersSheet
          workspaceSlug={workspaceSlug}
          onClose={() => setShowImport(false)}
          onImported={fetchMembers}
        />
      )}
    </div>
  );
}
