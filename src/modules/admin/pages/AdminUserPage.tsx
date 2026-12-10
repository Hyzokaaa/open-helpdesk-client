import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import { toast } from "react-toastify";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import useUnsavedChanges from "@modules/app/hooks/useUnsavedChanges";
import useUser from "@modules/user/hooks/useUser";
import PersonNotificationsCard from "@modules/user/components/person/PersonNotificationsCard";
import UserPreferencesEditor from "@modules/user/components/UserPreferencesEditor";
import PersonPageLayout from "@modules/user/components/person/PersonPageLayout";
import { PersonHeader, SettingCard, SettingRow } from "@modules/user/components/person/PersonParts";
import { useFieldSave } from "@modules/user/components/person/useFieldSave";
import SignupOrigin from "../components/SignupOrigin";
import SuspendModal from "../components/SuspendModal";
import {
  revokeUserSessions,
  sendUserPasswordReset,
  AdminUserDetail,
  getAdminUserDetail,
  setUserEmailsDisabled,
  toggleSystemAdmin,
  toggleUserActive,
  suspendUser,
  reactivateUser,
  updateAdminUserPreferences,
  updateUserProfile,
  verifyUserEmail,
} from "../services/admin.service";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

/**
 * A person's page for the system admins: their profile and sign-in email, their access to the
 * installation, their preferences, the workspaces they are in and deactivating their account.
 */
export default function AdminUserPage() {
  const { userId } = useParams();
  const { t, tEnum } = useTranslation();
  const formatDate = useFormatDate();
  const { user: me } = useUser();
  const { statusOf, save } = useFieldSave();
  const [person, setPerson] = useState<AdminUserDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState<"email" | "makeAdmin" | "removeAdmin" | "stopEmails" | "deactivate" | "suspend" | "reset" | "sessions" | null>(null);

  const load = (id: string) => getAdminUserDetail(id)
    .then((p) => { setPerson(p); setFirstName(p.firstName); setLastName(p.lastName); setEmail(p.email); })
    .catch(() => setFailed(true));

  useEffect(() => {
    if (userId) load(userId);
  }, [userId]);

  const nameDirty = !!person && (firstName.trim() !== person.firstName || lastName.trim() !== person.lastName);
  const emailDirty = !!person && email.trim().toLowerCase() !== person.email.toLowerCase();
  useUnsavedChanges(nameDirty || emailDirty);

  const backTo = "/dashboard/admin/users";
  if (!person || !userId) return <PersonPageLayout backTo={backTo} backLabel={t("admin.manageUsers")} identity={null} tabs={[]} failed={failed} />;

  const isMe = me?.id === userId;
  // Only a contact wherever they are: no team notices, their emails are set per workspace
  const contactOnly = !person.isSystemAdmin && person.workspaces.length > 0 && person.workspaces.every((ws) => ws.role === "user");
  const update = (change: Partial<AdminUserDetail>) => setPerson((p) => (p ? { ...p, ...change } : p));
  const name = `${person.firstName} ${person.lastName}`.trim() || person.email;
  // Suspended: inactive with the reason a system administrator gave; their workspaces may be too
  const suspended = !person.isActive && !!person.suspendedReason;

  const saveProfile = () => save("profile", async () => {
    const data = { firstName: firstName.trim(), lastName: lastName.trim(), ...(emailDirty ? { email: email.trim().toLowerCase() } : {}) };
    await updateUserProfile(userId, data);
    update({ firstName: data.firstName, lastName: data.lastName, ...(data.email ? { email: data.email, isEmailVerified: person.isEmailVerified } : {}) });
  });

  const identity = (
    <PersonHeader
      userId={userId}
      firstName={person.firstName}
      lastName={person.lastName}
      email={person.email}
      avatarUrl={person.avatarUrl}
      badges={[
        person.isActive ? { label: t("admin.active"), color: "green" as const } : suspended ? { label: t("workspaceSuspended.badge"), color: "red" as const } : { label: t("admin.inactive"), color: "gray" as const },
        ...(person.isSystemAdmin ? [{ label: t("admin.systemAdmin"), color: "primary" as const }] : []),
        person.isEmailVerified ? { label: t("memberEdit.emailVerified"), color: "green" as const } : { label: t("memberEdit.emailNotVerified"), color: "orange" as const },
        ...(person.emailsDisabled ? [{ label: t("admin.noEmails"), color: "orange" as const }] : []),
      ]}
    />
  );

  const facts = [
    { label: t("person.created"), value: person.createdAt ? formatDate(person.createdAt) : "—" },
    { label: t("person.signedUp"), value: <SignupOrigin method={person.signupMethod} source={person.signupSource} createdAt={null} /> },
    { label: t("memberEdit.workspaces"), value: String(person.workspaces.length) },
    { label: t("person.userId"), value: <code className="text-xs select-all">{userId}</code> },
  ];

  const activate = () => save("active", async () => { await toggleUserActive(userId, true); update({ isActive: true }); });
  // Brings back the workspaces suspended with them too, so the whole page is read again
  const reactivate = () => save("active", async () => { await reactivateUser(userId); await load(userId); toast.success(t("suspension.userReactivated")); });
  const actions = (
    <>
      <Button size="xs" color="light" disabled={isMe} loading={statusOf("active") === "saving"} onClick={() => (person.isActive ? setConfirm("deactivate") : suspended ? reactivate() : activate())}>
        <span className={person.isActive ? "text-red-700 dark:text-red-400" : undefined}>{person.isActive ? t("admin.deactivate") : suspended ? t("suspension.reactivate") : t("admin.activate")}</span>
      </Button>
      <ActionMenu
        label={t("common.moreActions")}
        items={[
          { label: t("person.sendReset"), onClick: () => setConfirm("reset") },
          { label: t("person.revokeSessions"), disabled: isMe, onClick: () => setConfirm("sessions") },
          // Never a system administrator: the server refuses it too
          ...(person.isActive && !person.isSystemAdmin && !isMe ? [{ label: t("suspension.suspend"), danger: true, onClick: () => setConfirm("suspend") }] : []),
        ]}
      />
      {isMe && <p className="basis-full text-xs text-muted">{t("person.notOnYourself")}</p>}
    </>
  );

  const banner = person.isActive ? undefined : suspended ? (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-800 px-4 py-2.5">
      <p className="text-sm text-red-900 dark:text-red-200 flex-1">
        <span className="font-body-semibold">{t("suspension.userBanner")}</span> {person.suspendedReason}
      </p>
      <Button size="xs" color="light" loading={statusOf("active") === "saving"} onClick={reactivate}>{t("suspension.reactivate")}</Button>
    </div>
  ) : (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-2.5">
      <p className="text-sm text-amber-900 dark:text-amber-200 flex-1">{t("person.deactivatedBanner")}</p>
      <Button size="xs" color="light" loading={statusOf("active") === "saving"} onClick={activate}>{t("admin.activate")}</Button>
    </div>
  );

  return (
    <>
    <PersonPageLayout
      backTo={backTo}
      backLabel={t("admin.manageUsers")}
      identity={identity}
      facts={facts}
      actions={actions}
      banner={banner}
      tabs={[
        { id: "profile", label: t("person.profile"), content: (
      <SettingCard title={t("person.profile")}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
          <FormInput label={t("admin.firstName")}><Input value={firstName} onChange={setFirstName} size="sm" /></FormInput>
          <FormInput label={t("admin.lastName")}><Input value={lastName} onChange={setLastName} size="sm" /></FormInput>
        </div>
        <FormInput label={t("person.loginEmail")}><Input type="email" value={email} onChange={setEmail} size="sm" /></FormInput>
        {!person.isEmailVerified && (
          <div className="flex flex-wrap items-center gap-3 -mt-1 mb-2">
            <StatusBadge label={t("memberEdit.emailNotVerified")} color="orange" size="xs" />
            <span className="text-xs text-muted flex-1">{t("person.verifyHint")}</span>
            <Button size="xs" color="light" loading={statusOf("verify") === "saving"} onClick={() => save("verify", async () => { await verifyUserEmail(userId); update({ isEmailVerified: true }); })}>
              {t("memberEdit.verifyEmail")}
            </Button>
          </div>
        )}
        {(nameDirty || emailDirty) && (
          <div className="flex justify-end gap-2 mt-2">
            <Button size="xs" color="light" onClick={() => { setFirstName(person.firstName); setLastName(person.lastName); setEmail(person.email); }}>{t("admin.cancel")}</Button>
            <Button size="xs" color="primary" loading={statusOf("profile") === "saving"} disabled={!firstName.trim() || !EMAIL.test(email.trim())} onClick={() => (emailDirty ? setConfirm("email") : saveProfile())}>
              {t("settings.save")}
            </Button>
          </div>
        )}
      </SettingCard>
        ) },
        { id: "access", label: t("person.tabAccess"), content: (
      <>
      <SettingCard title={t("person.access")}>
        <SettingRow label={t("admin.systemAdmin")} hint={isMe ? t("person.notOnYourself") : t("person.systemAdminHint")} status={statusOf("systemAdmin")} labelId="admin-system-admin">
          <Switch checked={person.isSystemAdmin} labelledBy="admin-system-admin" disabled={isMe || statusOf("systemAdmin") === "saving"}
            onChange={(on) => setConfirm(on ? "makeAdmin" : "removeAdmin")} />
        </SettingRow>
        <SettingRow label={t("admin.stopEmails")} hint={t("admin.noEmailsHint")} status={statusOf("emails")} labelId="admin-stop-emails">
          <Switch checked={person.emailsDisabled} labelledBy="admin-stop-emails" disabled={statusOf("emails") === "saving"}
            onChange={(on) => (on ? setConfirm("stopEmails") : save("emails", async () => update(await setUserEmailsDisabled(userId, false))))} />
        </SettingRow>
      </SettingCard>
      <SettingCard title={t("memberEdit.workspaces")}>
        {person.workspaces.length === 0 ? (
          <p className="text-sm text-muted">{t("memberEdit.noWorkspaces")}</p>
        ) : (
          <ul className="divide-y divide-border-row">
            {person.workspaces.map((ws) => (
              <li key={ws.id}>
                <Link to={workspacePath(ws.slug, `members/${userId}`)} state={{ backTo: `/dashboard/admin/users/${userId}?tab=access`, backLabel: name }} className="flex items-center gap-3 py-2.5 group">
                  <span aria-hidden="true" className="w-7 h-7 rounded-md bg-primary/10 text-primary text-exs font-body-bold grid place-items-center shrink-0">{initials(ws.name)}</span>
                  <span className="flex-1 min-w-0 truncate text-sm font-body-semibold text-heading group-hover:text-primary">{ws.name}</span>
                  {ws.workspaceSuspended && <StatusBadge label={t("suspension.workspaceBadge")} color="red" size="xs" />}
                  {ws.suspended && <StatusBadge label={t("person.suspended")} color="red" size="xs" />}
                  <StatusBadge label={tEnum("role", ws.role)} color="gray" size="xs" />
                  <span aria-hidden="true" className="text-subtle">›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SettingCard>
      </>
        ) },
        { id: "notifications", label: t("person.tabNotifications"), content: contactOnly ? (
      <SettingCard title={t("person.customerEmails")}>
        <p className="text-sm text-muted">{t("person.contactEmailsPerWorkspace")}</p>
        <ul className="mt-3 divide-y divide-border-row">
          {person.workspaces.map((ws) => (
            <li key={ws.id}>
              <Link to={workspacePath(ws.slug, `members/${userId}?tab=notifications`)} state={{ backTo: `/dashboard/admin/users/${userId}?tab=notifications`, backLabel: name }} className="flex items-center gap-3 py-2.5 text-sm font-body-semibold text-heading hover:text-primary">
                <span className="flex-1 min-w-0 truncate">{ws.name}</span>
                <span aria-hidden="true" className="text-subtle">›</span>
              </Link>
            </li>
          ))}
        </ul>
      </SettingCard>
    ) : <PersonNotificationsCard base={`/users/${userId}`} editable /> },
        { id: "preferences", label: t("settings.preferences"), content: (
      <SettingCard title={t("settings.preferences")}>
        <UserPreferencesEditor
          value={person.preferences}
          editable
          statusOf={statusOf}
          onChange={(field, change) => {
            const before = person.preferences;
            update({ preferences: { ...before, ...change } });
            save(field, async () => update({ preferences: await updateAdminUserPreferences(userId, change) }), () => update({ preferences: before }));
          }}
        />
      </SettingCard>
        ) },
      ]}
    />

      {confirm === "email" && (
        <ConfirmModal
          title={t("person.changeEmailTitle")}
          message={t("person.changeEmailMessage").replace("{old}", person.email).replace("{new}", email.trim().toLowerCase())}
          confirmLabel={t("person.changeEmail")}
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); saveProfile(); }}
        />
      )}
      {(confirm === "makeAdmin" || confirm === "removeAdmin") && (
        <ConfirmModal
          title={confirm === "makeAdmin" ? t("admin.makeAdmin") : t("admin.removeAdmin")}
          message={t(confirm === "makeAdmin" ? "admin.confirmMakeAdmin" : "admin.confirmRemoveAdmin").replace("{name}", name)}
          confirmLabel={confirm === "makeAdmin" ? t("admin.makeAdmin") : t("admin.removeAdmin")}
          danger={confirm === "removeAdmin"}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const on = confirm === "makeAdmin";
            setConfirm(null);
            save("systemAdmin", async () => { await toggleSystemAdmin(userId, on); update({ isSystemAdmin: on }); });
          }}
        />
      )}
      {confirm === "stopEmails" && (
        <ConfirmModal
          title={`${t("admin.stopEmails")} · ${name}`}
          message={t("admin.noEmailsHint")}
          confirmLabel={t("admin.stopEmails")}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); save("emails", async () => update(await setUserEmailsDisabled(userId, true))); }}
        />
      )}
      {confirm === "reset" && (
        <ConfirmModal
          title={t("person.sendReset")}
          message={t("person.sendResetMessage").replace("{email}", person.email)}
          confirmLabel={t("person.sendResetConfirm")}
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); save("reset", async () => { if (await sendUserPasswordReset(userId)) toast.success(t("person.resetSent")); else toast.error(t("person.resetNotSent")); }); }}
        />
      )}
      {confirm === "sessions" && (
        <ConfirmModal
          title={t("person.revokeSessions")}
          message={t("person.revokeSessionsMessage").replace("{name}", name)}
          confirmLabel={t("person.revokeSessionsConfirm")}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); save("sessions", async () => { await revokeUserSessions(userId); toast.success(t("person.sessionsRevoked")); }); }}
        />
      )}
      {confirm === "deactivate" && (
        <ConfirmModal
          title={t("admin.deactivate")}
          message={t("admin.confirmDeactivate").replace("{name}", name)}
          confirmLabel={t("admin.deactivate")}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => { setConfirm(null); save("active", async () => { await toggleUserActive(userId, false); update({ isActive: false }); }); }}
        />
      )}
      {confirm === "suspend" && (
        <SuspendModal
          title={t("suspension.userTitle").replace("{name}", name)}
          message={t("suspension.userMessage")}
          busy={statusOf("active") === "saving"}
          onCancel={() => setConfirm(null)}
          onConfirm={(reason) => { setConfirm(null); save("active", async () => { await suspendUser(userId, reason); await load(userId); toast.success(t("suspension.userSuspended")); }); }}
        />
      )}
    </>
  );
}
