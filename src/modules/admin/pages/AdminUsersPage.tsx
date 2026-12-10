import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { toast } from "react-toastify";
import clsx from "clsx";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import useListQuery from "@modules/app/hooks/useListQuery";
import useUser from "@modules/user/hooks/useUser";
import {
  UserItem,
  UserDirectoryPage,
  UserDirectoryStatus,
  listUsersPage,
  createUser,
  toggleSystemAdmin,
  toggleUserActive,
  reactivateUser,
  setUserEmailsDisabled,
} from "../services/admin.service";
import useTranslation from "@modules/app/i18n/useTranslation";
import { isPasswordAcceptable } from "@modules/user/domain/password-policy";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import SignupOrigin from "../components/SignupOrigin";
import UserAvatar from "@modules/user/components/UserAvatar";

type UserSortField = "createdAt" | "name" | "email" | "isSystemAdmin" | "isActive" | "signupChannel";
const USER_SORT_FIELDS: readonly UserSortField[] = ["createdAt", "name", "email", "isSystemAdmin", "isActive", "signupChannel"];
const STATUSES: UserDirectoryStatus[] = ["all", "active", "inactive", "admins"];

/** The table's columns, each with the server field it sorts by. */
const COLUMNS: (TableColumn & { sortField: UserSortField })[] = [
  { key: "name", labelKey: "admin.col.name", sortField: "name", hideable: false },
  { key: "email", labelKey: "admin.col.email", sortField: "email" },
  { key: "role", labelKey: "admin.col.role", sortField: "isSystemAdmin" },
  { key: "status", labelKey: "admin.col.status", sortField: "isActive" },
  { key: "signupOrigin", labelKey: "admin.col.signupOrigin", sortField: "signupChannel" },
];

export default function AdminUsersPage() {
  const { user } = useUser();
  const { t } = useTranslation();

  const list = useListQuery<UserSortField>({ storageKey: "admin-users-page-size", fields: USER_SORT_FIELDS, defaultSort: { by: "createdAt", order: "desc" } });
  const [params, setParams] = useSearchParams();
  const status = (STATUSES as string[]).includes(params.get("status") ?? "") ? (params.get("status") as UserDirectoryStatus) : "all";
  const [data, setData] = useState<UserDirectoryPage | null>(null);
  const [failed, setFailed] = useState(false);
  const users = data?.items ?? [];

  const [showCreateUser, setShowCreateUser] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(true);
  const [creatingUser, setCreatingUser] = useState(false);

  const [confirmToggleAdmin, setConfirmToggleAdmin] = useState<UserItem | null>(null);
  const [confirmToggleActive, setConfirmToggleActive] = useState<UserItem | null>(null);
  const [confirmStopEmails, setConfirmStopEmails] = useState<UserItem | null>(null);
  const navigate = useNavigate();

  // From the server: the page holds only some of the administrators
  const activeAdminCount = data?.activeAdmins ?? 0;

  const table = useTableLayout("admin.users", COLUMNS);

  // Names and emails A→Z first; the rest (role, status, origin) with the notable ones first
  const toggleSort = (field: string) => list.sortBy(field as UserSortField, field === "name" || field === "email" ? "asc" : "desc");

  const setStatus = (next: UserDirectoryStatus) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next === "all") out.delete("status");
      else out.set("status", next);
      out.delete("page");
      return out;
    });

  const fetchData = useCallback(async () => {
    setFailed(false);
    try {
      const page = await listUsersPage({ q: list.query || undefined, status, sort: list.sort.by, order: list.sort.order, page: list.page, limit: list.limit });
      // The last person of a later page deactivated or filtered out: show the page before
      if (page.items.length === 0 && page.total > 0 && list.page > 1) list.setPage(Math.ceil(page.total / list.limit));
      else setData(page);
    } catch {
      setFailed(true);
    }
  }, [list.query, status, list.sort.by, list.sort.order, list.page, list.limit]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (!user?.isSystemAdmin) return <Navigate to="/dashboard" replace />;

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordAcceptable(password)) {
      toast.error(t("settings.passwordPolicy"));
      return;
    }
    setCreatingUser(true);
    try {
      await createUser({ email, password, firstName, lastName, isSystemAdmin: isAdmin, isEmailVerified });
      setFirstName(""); setLastName(""); setEmail(""); setPassword(""); setIsAdmin(false); setIsEmailVerified(true);
      setShowCreateUser(false);
      fetchData();
      toast.success(t("admin.userCreated"));
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || t("admin.createUserError"));
    } finally { setCreatingUser(false); }
  };

  const handleToggleAdmin = async (target: UserItem) => {
    try {
      await toggleSystemAdmin(target.id, !target.isSystemAdmin);
      setConfirmToggleAdmin(null);
      fetchData();
    } catch (err: any) { toast.error(err?.message || t("admin.updateAdminError")); }
  };


  const activeLabel = (u: UserItem) => (u.isActive ? t("admin.deactivate") : u.suspendedReason ? t("suspension.reactivate") : t("admin.activate"));

  const handleToggleActive = async (target: UserItem) => {
    try {
      // A suspended person is reactivated instead, which brings back the workspaces suspended with them
      if (!target.isActive && target.suspendedReason) await reactivateUser(target.id);
      else await toggleUserActive(target.id, !target.isActive);
      setConfirmToggleActive(null);
      fetchData();
    } catch (err: any) { toast.error(err?.message || t("admin.updateStatusError")); }
  };

  const handleToggleEmails = async (target: UserItem) => {
    try {
      const { emailsDisabled } = await setUserEmailsDisabled(target.id, !target.emailsDisabled);
      setConfirmStopEmails(null);
      setData((d) => d && { ...d, items: d.items.map((u) => (u.id === target.id ? { ...u, emailsDisabled } : u)) });
    } catch (err: any) { toast.error(err?.message || t("admin.emailsError")); }
  };

  if (!data && !failed) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;

  return (
    <div className="w-full">
      {confirmToggleAdmin && (
        <ConfirmModal
          title={confirmToggleAdmin.isSystemAdmin ? t("admin.removeAdmin") : t("admin.makeAdmin")}
          message={t(confirmToggleAdmin.isSystemAdmin ? "admin.confirmRemoveAdmin" : "admin.confirmMakeAdmin").replace("{name}", `${confirmToggleAdmin.firstName} ${confirmToggleAdmin.lastName}`)}
          confirmLabel={confirmToggleAdmin.isSystemAdmin ? t("admin.removeAdmin") : t("admin.makeAdmin")}
          danger={confirmToggleAdmin.isSystemAdmin}
          onConfirm={() => handleToggleAdmin(confirmToggleAdmin)}
          onCancel={() => setConfirmToggleAdmin(null)}
        />
      )}

      {confirmStopEmails && (
        <ConfirmModal
          title={`${t("admin.stopEmails")} · ${confirmStopEmails.firstName} ${confirmStopEmails.lastName}`.trim()}
          message={t("admin.noEmailsHint")}
          confirmLabel={t("admin.stopEmails")}
          danger
          onConfirm={() => handleToggleEmails(confirmStopEmails)}
          onCancel={() => setConfirmStopEmails(null)}
        />
      )}

      {confirmToggleActive && (
        <ConfirmModal
          title={activeLabel(confirmToggleActive)}
          message={t(confirmToggleActive.isActive ? "admin.confirmDeactivate" : confirmToggleActive.suspendedReason ? "suspension.confirmReactivateUser" : "admin.confirmActivate").replace("{name}", `${confirmToggleActive.firstName} ${confirmToggleActive.lastName}`.trim())}
          confirmLabel={activeLabel(confirmToggleActive)}
          danger={confirmToggleActive.isActive}
          onConfirm={() => handleToggleActive(confirmToggleActive)}
          onCancel={() => setConfirmToggleActive(null)}
        />
      )}

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-body-bold text-heading">{t("admin.manageUsers")}</h2>
        <Button size="sm" onClick={() => setShowCreateUser(!showCreateUser)}>
          {showCreateUser ? t("admin.cancel") : t("admin.newUser")}
        </Button>
      </div>

      {showCreateUser && (
        <Sheet closeLabel={t("common.close")} onClose={() => setShowCreateUser(false)}>
          <h3 className="text-lg font-body-bold text-heading mb-4">{t("admin.newUser")}</h3>
          <form onSubmit={handleCreateUser}>
            <div className="flex gap-4">
              <FormInput label={t("admin.firstName")} required className="flex-1">
                <Input placeholder={t("admin.firstNamePlaceholder")} value={firstName} onChange={setFirstName} required />
              </FormInput>
              <FormInput label={t("admin.lastName")} required className="flex-1">
                <Input placeholder={t("admin.lastNamePlaceholder")} value={lastName} onChange={setLastName} required />
              </FormInput>
            </div>
            <div className="flex gap-4">
              <FormInput label={t("admin.email")} required className="flex-1">
                <Input type="email" placeholder="user@example.com" value={email} onChange={setEmail} required />
              </FormInput>
              <FormInput label={t("admin.password")} required className="flex-1">
                <Input type="password" placeholder={t("admin.passwordPlaceholder")} value={password} onChange={setPassword} required />
              </FormInput>
            </div>
            <div className="flex gap-6 mb-4">
              <Checkbox checked={isAdmin} onChange={setIsAdmin} label={t("admin.systemAdmin")} />
              <Checkbox checked={isEmailVerified} onChange={setIsEmailVerified} label={t("admin.emailVerified")} />
            </div>
            <Button type="submit" size="sm" loading={creatingUser}>{t("admin.createUser")}</Button>
          </form>
        </Sheet>
      )}

      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <SearchInput value={list.search} onChange={list.setSearch} placeholder={t("admin.searchUsers")} />
        <div className="sm:w-48">
          <Select
            options={STATUSES}
            label={(s) => t(`admin.userStatus.${s}` as const)}
            value={(s) => s === status}
            onChange={setStatus}
            ariaLabel={t("admin.userStatusFilter")}
          />
        </div>
      </div>

      {failed ? (
        <p className="text-sm text-danger py-6">{t("admin.usersLoadError")}</p>
      ) : users.length === 0 ? (
        <p className="text-sm text-muted py-6">{t(list.query || status !== "all" ? "admin.usersNoMatches" : "admin.usersEmpty")}</p>
      ) : (
      <>
      <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
        <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full table-fixed", table.tableClassName)}>
          <thead>
            <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)} menuClassName="bg-surface-hover sticky right-0">
              {(col) => (
                <ColumnHeader
                  key={col.key}
                  layout={table.headerProps(col.key)}
                  field={col.sortField}
                  sort={list.sort}
                  onSort={toggleSort}
                >
                  {t(col.labelKey)}
                </ColumnHeader>
              )}
            </LayoutHeaderRow>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-border-row">
                {table.columns.map((col) => (
                  <td key={col.key} className="px-4 py-3">
                    {col.key === "name" && (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar avatarUrl={u.avatarUrl} userId={u.id} firstName={u.firstName} lastName={u.lastName} size="sm" />
                        <a href={`/dashboard/admin/users/${u.id}`} onClick={(e) => { if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); navigate(`/dashboard/admin/users/${u.id}`); }} className="text-sm font-body-semibold text-heading block truncate hover:text-primary hover:underline">{u.firstName} {u.lastName}</a>
                      </div>
                    )}
                    {col.key === "email" && (
                      <span className="text-sm text-muted block truncate" title={u.email}>{u.email}</span>
                    )}
                    {col.key === "role" && (
                      u.isSystemAdmin
                        ? <StatusBadge label={t("admin.systemAdmin")} color="primary" size="xs" />
                        : <StatusBadge label={t("admin.user")} color="gray" size="xs" />
                    )}
                    {col.key === "status" && (
                      <div className="flex flex-wrap gap-1">
                        {u.isActive
                          ? <StatusBadge label={t("admin.active")} color="green" size="xs" />
                          : u.suspendedReason
                            ? <span title={u.suspendedReason}><StatusBadge label={t("workspaceSuspended.badge")} color="red" size="xs" /></span>
                            : <StatusBadge label={t("admin.inactive")} color="gray" size="xs" />}
                        {u.emailsDisabled && (
                          <span title={t("admin.noEmailsHint")}><StatusBadge label={t("admin.noEmails")} color="orange" size="xs" /></span>
                        )}
                      </div>
                    )}
                    {col.key === "signupOrigin" && (
                      <SignupOrigin method={u.signupMethod} source={u.signupSource} createdAt={u.createdAt} />
                    )}
                  </td>
                ))}
                <td className="px-2 py-3 sticky right-0 bg-surface">
                  {(() => {
                    const isLastAdmin = u.isSystemAdmin && u.isActive && activeAdminCount <= 1;
                    const items = [
                      { label: t("memberEdit.edit"), onClick: () => navigate(`/dashboard/admin/users/${u.id}`) },
                      ...(!isLastAdmin ? [{
                        label: u.isSystemAdmin ? t("admin.removeAdmin") : t("admin.makeAdmin"),
                        onClick: () => setConfirmToggleAdmin(u),
                      }] : []),
                      ...((!isLastAdmin && u.id !== user?.id) ? [{
                        label: activeLabel(u),
                        onClick: () => setConfirmToggleActive(u),
                        danger: u.isActive,
                      }] : []),
                      {
                        label: u.emailsDisabled ? t("admin.resumeEmails") : t("admin.stopEmails"),
                        onClick: () => (u.emailsDisabled ? handleToggleEmails(u) : setConfirmStopEmails(u)),
                      },
                    ];
                    return items.length > 0 ? <ActionMenu label={t("common.moreActions")} items={items} /> : null;
                  })()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={list.page} total={data!.total} limit={list.limit} onPageChange={list.setPage} onLimitChange={list.setLimit} noun={t("admin.usersNoun")} />
      </>
      )}
    </div>
  );
}
