import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import {
  ContactOrigin,
  WorkspacePeoplePage,
  WorkspacePersonItem,
  listContactsPage,
  removeMember,
  setContactEmailsDisabled,
} from "../services/workspace.service";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useListQuery from "@modules/app/hooks/useListQuery";
import useFormatDay from "@modules/app/hooks/useFormatDay";
import { Organization, listOrganizations } from "@modules/organization/services/organization.service";
import InviteSheet from "../components/InviteSheet";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import UserAvatar from "@modules/user/components/UserAvatar";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
type ContactSortField = "name" | "email" | "organization" | "origin" | "joinedAt";
const CONTACT_SORT_FIELDS: readonly ContactSortField[] = ["name", "email", "organization", "origin", "joinedAt"];
const ORIGINS: ContactOrigin[] = ["all", "email", "invited"];

/** The table's columns, each sorting by its own field; `className` goes on the header and the cells. */
const COLUMNS: (TableColumn & { key: ContactSortField })[] = [
  { key: "name", labelKey: "admin.col.name", hideable: false, className: "w-[200px]" },
  { key: "email", labelKey: "admin.col.email" },
  { key: "organization", labelKey: "ticketDetail.organization", className: "hidden md:table-cell" },
  { key: "origin", labelKey: "contacts.origin", className: "w-[100px]" },
  { key: "joinedAt", labelKey: "contacts.colAdded", className: "hidden lg:table-cell w-[110px]" },
];

export default function WorkspaceContactsPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { can } = usePermissions(workspaceSlug);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const formatDay = useFormatDay();
  const list = useListQuery<ContactSortField>({ storageKey: "workspace-contacts-page-size", fields: CONTACT_SORT_FIELDS, defaultSort: { by: "joinedAt", order: "desc" } });
  const [params, setParams] = useSearchParams();
  const organizationId = params.get("organization") ?? "";
  const origin = (ORIGINS as string[]).includes(params.get("origin") ?? "") ? (params.get("origin") as ContactOrigin) : "all";
  const emailsStopped = params.get("emails") === "stopped";
  const setFilter = (key: "organization" | "origin" | "emails", value: string) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (!value || value === "all") out.delete(key);
      else out.set(key, value);
      out.delete("page");
      return out;
    });
  const filtered = !!list.query || !!organizationId || origin !== "all" || emailsStopped;
  const [data, setData] = useState<WorkspacePeoplePage | null>(null);
  const [failed, setFailed] = useState(false);
  const contacts = data?.items ?? [];
  const [removeMemberId, setRemoveMemberId] = useState<string | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [showInvite, setShowInvite] = useState(false);

  const canManage = can(P.WORKSPACE_MEMBERS_MANAGE);
  // A contact's page is a member's page: the same place to change everything about them
  const personPath = (userId: string) => workspacePath(workspaceSlug, `members/${userId}`);

  const fetchContacts = useCallback(async () => {
    if (!workspaceSlug) return;
    setFailed(false);
    try {
      const page = await listContactsPage(workspaceSlug, {
        q: list.query || undefined, organizationId, origin, emailsStopped,
        sort: list.sort.by, order: list.sort.order, page: list.page, limit: list.limit,
      });
      // The last one of a later page removed or filtered out: show the page before
      if (page.items.length === 0 && page.total > 0 && list.page > 1) list.setPage(Math.ceil(page.total / list.limit));
      else setData(page);
    } catch {
      setFailed(true);
      toast.error(t("contacts.loadError"));
    }
  }, [workspaceSlug, list.query, organizationId, origin, emailsStopped, list.sort.by, list.sort.order, list.page, list.limit]);

  useEffect(() => { fetchContacts(); }, [fetchContacts]);
  useEffect(() => {
    if (workspaceSlug) listOrganizations(workspaceSlug).then(setOrgs).catch(() => {});
  }, [workspaceSlug]);
  // The organization column only when the workspace has organizations
  const columns = useMemo(() => (orgs.length > 0 ? COLUMNS : COLUMNS.filter((c) => c.key !== "organization")), [orgs.length]);
  const table = useTableLayout("workspace.contacts", columns);
  const sortBy = (field: ContactSortField) => list.sortBy(field, field === "joinedAt" ? "desc" : "asc");

  /** Stops or resumes the emails to a contact, keeping the row as the server now has it. */
  const handleToggleEmails = async (m: WorkspacePersonItem) => {
    if (!workspaceSlug) return;
    try {
      const result = await setContactEmailsDisabled(workspaceSlug, m.userId, !m.emailsDisabled);
      setData((page) => page && { ...page, items: page.items.map((c) => (c.userId === m.userId ? { ...c, ...result } : c)) });
      toast.success(t(result.emailsDisabled ? "contacts.emailsStopped" : "contacts.emailsResumed"));
    } catch {
      toast.error(t("contacts.emailsError"));
    }
  };

  /** Who stopped the emails to a contact, said in a few words. */
  const noEmailsOrigin = (m: WorkspacePersonItem) => {
    const reason = m.emailsDisabledReason;
    if (!reason) return t("contacts.noEmails");
    return reason.by === "rule"
      ? t("contacts.noEmailsByRule").replace("{rule}", reason.ruleName)
      : t("contacts.noEmailsByAdmin").replace("{name}", reason.userName);
  };

  const handleRemove = async () => {
    if (!workspaceSlug || !removeMemberId) return;
    try {
      await removeMember(workspaceSlug, removeMemberId);
      setRemoveMemberId(null);
      fetchContacts();
      toast.success(t("members.removed"));
    } catch {
      toast.error(t("members.removeError"));
    }
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-body-bold text-heading">{t("sidebar.contacts")}</h2>
        {canManage && (
          <Button size="sm" onClick={() => setShowInvite(true)}>
            {t("contacts.invite")}
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-3">
        <SearchInput value={list.search} onChange={list.setSearch} placeholder={t("admin.searchUsers")} />
        {orgs.length > 0 && (
          <div className="sm:w-52">
            <Select
              options={["", ...orgs.map((o) => o.id)]}
              label={(id) => (id ? orgs.find((o) => o.id === id)?.name ?? id : t("contacts.allOrganizations"))}
              value={(id) => id === organizationId}
              onChange={(id) => setFilter("organization", id)}
              ariaLabel={t("contacts.organizationFilter")}
              searchable={orgs.length > 8}
            />
          </div>
        )}
        <div className="sm:w-44">
          <Select
            options={ORIGINS}
            label={(o) => t(`contacts.origin.${o}` as const)}
            value={(o) => o === origin}
            onChange={(o) => setFilter("origin", o)}
            ariaLabel={t("contacts.originFilter")}
          />
        </div>
        <Checkbox checked={emailsStopped} onChange={(on) => setFilter("emails", on ? "stopped" : "")} label={t("contacts.onlyEmailsStopped")} size="xs" />
      </div>

      {!data && !failed ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : failed ? (
        <p className="text-sm text-danger py-6">{t("contacts.loadError")}</p>
      ) : contacts.length === 0 && !filtered ? (
        <EmptyState bordered icon="contacts" title={t("emptyState.contacts.title")} description={t("emptyState.contacts.description")} />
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
              {contacts.map((m) => (
                <tr key={m.id} className="border-b border-border-row">
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-3", col.className, col.key === "name" && !table.tableStyle && "max-w-[200px]")}>
                      {col.key === "name" && (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar avatarUrl={m.avatarUrl} userId={m.userId} firstName={m.firstName} lastName={m.lastName} size="sm" />
                          <div className="min-w-0">
                            {canManage ? (
                              <a
                                href={personPath(m.userId)}
                                onClick={(e) => { if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); navigate(personPath(m.userId)); }}
                                className="text-sm font-body-semibold text-heading block truncate hover:text-primary hover:underline"
                              >
                                {m.firstName} {m.lastName}
                              </a>
                            ) : (
                              <span className="text-sm font-body-semibold text-heading block truncate">{m.firstName} {m.lastName}</span>
                            )}
                            {m.emailsDisabled && (
                              <span className="flex items-center gap-1.5 mt-0.5 min-w-0" title={noEmailsOrigin(m)}>
                                <span className="shrink-0 whitespace-nowrap"><StatusBadge label={t("contacts.noEmails")} color="orange" size="xs" /></span>
                                {m.emailsDisabledReason && <span className="text-exs text-muted truncate">{noEmailsOrigin(m)}</span>}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                      {col.key === "email" && <span className="text-sm text-muted block truncate" title={m.email}>{m.email}</span>}
                      {col.key === "organization" && <span className="text-sm text-muted block truncate">{m.organizationName ?? "—"}</span>}
                      {col.key === "origin" && (
                        <StatusBadge
                          label={m.autoCreated ? t("contacts.fromEmail") : t("contacts.invited")}
                          color="gray"
                          size="xs"
                        />
                      )}
                      {col.key === "joinedAt" && <span className="text-sm text-muted whitespace-nowrap">{m.joinedAt ? formatDay(m.joinedAt) : "—"}</span>}
                    </td>
                  ))}
                  <td className="px-2 py-3">
                    {(canManage || can(P.REPORT_VIEW)) && (
                      <ActionMenu label={t("common.moreActions")} items={[
                        ...(canManage ? [{
                          label: t("memberEdit.edit"),
                          onClick: () => navigate(personPath(m.userId)),
                        }] : []),
                        ...(canManage ? [{
                          label: t(m.emailsDisabled ? "contacts.resumeEmails" : "contacts.stopEmails"),
                          onClick: () => handleToggleEmails(m),
                        }] : []),
                        ...(canManage ? [{
                          label: t("members.remove"),
                          onClick: () => setRemoveMemberId(m.userId),
                          danger: true,
                        }] : []),
                      ]} />
                    )}
                  </td>
                </tr>
              ))}
              {contacts.length === 0 && (
                <tr><td colSpan={table.columns.length + 1}><p className="text-sm text-muted p-6">{t("admin.usersNoMatches")}</p></td></tr>
              )}
            </tbody>
          </table>
        </div>
        {data && <Pagination page={list.page} total={data.total} limit={list.limit} onPageChange={list.setPage} onLimitChange={list.setLimit} noun={t("contacts.noun")} />}
        </>
      )}


      {showInvite && workspaceSlug && (
        <InviteSheet
          workspaceSlug={workspaceSlug}
          fixedRole="user"
          onClose={() => setShowInvite(false)}
          // What was just invited shows on the invitations page, not here
          onSent={() => navigate(workspacePath(workspaceSlug, `invitations`))}
        />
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
    </div>
  );
}
