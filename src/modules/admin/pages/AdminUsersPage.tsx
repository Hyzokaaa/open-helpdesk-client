import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import useColumnDrag from "@modules/shared/hooks/useColumnDrag";
import SortableTh from "@modules/app/modules/ui/components/SortableTh/SortableTh";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import useUser from "@modules/user/hooks/useUser";
import {
  UserItem,
  listAllUsers,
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

export default function AdminUsersPage() {
  const { user } = useUser();
  const { t } = useTranslation();

  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("DESC");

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

  const activeAdminCount = users.filter(u => u.isSystemAdmin && u.isActive).length;

  const columnKeys = ["name", "email", "role", "status", "signupOrigin"];
  const sensors = useSensors(useSensor(PointerSensor));
  const { order, handleDragEnd, reorder } = useColumnDrag(columnKeys);

  const columns = [
    { key: "name", label: t("admin.col.name"), sortable: true, sortField: "firstName" },
    { key: "email", label: t("admin.col.email"), sortable: true, sortField: "email" },
    { key: "role", label: t("admin.col.role"), sortable: true, sortField: "isSystemAdmin" },
    { key: "status", label: t("admin.col.status"), sortable: true, sortField: "isActive" },
    { key: "signupOrigin", label: t("admin.col.signupOrigin"), sortable: true, sortField: "signupChannel" },
  ];

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy(field);
      setSortOrder("ASC");
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const u = await listAllUsers({ sortBy, sortOrder });
      setUsers(u);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [sortBy, sortOrder]);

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
      setUsers((all) => all.map((u) => (u.id === target.id ? { ...u, emailsDisabled } : u)));
    } catch (err: any) { toast.error(err?.message || t("admin.emailsError")); }
  };

  if (loading) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;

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

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <div className="bg-surface border border-border-card rounded-lg overflow-hidden">
        <table className="w-full table-fixed">
          <thead>
            <SortableContext items={order} strategy={horizontalListSortingStrategy}>
            <tr className="border-b border-border-card bg-surface-hover">
              {reorder(columns).map((col) => (
                <SortableTh
                  key={col.key}
                  id={col.key}
                  sortable={col.sortable}
                  onClick={() => col.sortable && col.sortField && toggleSort(col.sortField)}
                >
                  {col.label}
                  {col.sortField && sortBy === col.sortField && (
                    <span className="text-primary">
                      {sortOrder === "ASC" ? "↑" : "↓"}
                    </span>
                  )}
                </SortableTh>
              ))}
              <th className="px-2 py-3 bg-surface-hover sticky right-0 w-10" />
            </tr>
            </SortableContext>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-border-row">
                {reorder(columns).map((col) => (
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
      </DndContext>
    </div>
  );
}
