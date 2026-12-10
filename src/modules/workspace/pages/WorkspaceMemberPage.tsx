import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "react-toastify";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUnsavedChanges from "@modules/app/hooks/useUnsavedChanges";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import useUser from "@modules/user/hooks/useUser";
import PersonNotificationsCard from "@modules/user/components/person/PersonNotificationsCard";
import PersonTicketsCard from "@modules/user/components/person/PersonTicketsCard";
import PersonNotesCard from "@modules/user/components/person/PersonNotesCard";
import CustomerEmailsCard from "@modules/user/components/person/CustomerEmailsCard";
import UserPreferencesEditor from "@modules/user/components/UserPreferencesEditor";
import PersonPageLayout from "@modules/user/components/person/PersonPageLayout";
import { PersonHeader, ReadOnlyField, SettingCard, SettingRow } from "@modules/user/components/person/PersonParts";
import { useFieldSave } from "@modules/user/components/person/useFieldSave";
import SignupOrigin from "@modules/admin/components/SignupOrigin";
import { listOrganizations, type Organization } from "@modules/organization/services/organization.service";
import usePermissions from "../hooks/usePermissions";
import { P } from "../domain/permissions";
import { isTeamRole } from "../domain/team-role";
import { notifyMembershipChanged } from "../domain/membership-events";
import {
  MemberDetail,
  PersonLockReason,
  changeMemberEmail,
  changeMemberRole,
  getMemberDetail,
  removeMember,
  revokeMemberSessions,
  sendMemberPasswordReset,
  setMemberCustomerEmails,
  updateMemberNotes,
  setContactEmailsDisabled,
  setMemberSuspended,
  updateContactName,
  updateMemberOrganization,
  updateMemberPreferences,
} from "../services/workspace.service";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
const ROLES = ["admin", "supervisor", "agent", "user"] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roleColor = (r: string) => (r === "admin" ? "primary" as const : r === "agent" ? "blue" as const : "gray" as const);

/**
 * A member's page for the workspace's admin: their place in the workspace, their profile and
 * preferences (when this workspace alone has them) and suspending or removing them.
 */
export default function WorkspaceMemberPage() {
  const { userId } = useParams();
  const workspaceSlug = useWorkspaceSlug();
  const slug = workspaceSlug ?? "";
  const navigate = useNavigate();
  const { t, tEnum, formatDate } = useTranslationWithDate();
  const { user: me } = useUser();
  const { can } = usePermissions(workspaceSlug);
  const { statusOf, save } = useFieldSave();
  const [member, setMember] = useState<MemberDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [organizations, setOrganizations] = useState<Organization[] | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState<"email" | "suspend" | "remove" | "reset" | "sessions" | null>(null);

  // Back to the list they are on: contacts have theirs
  const isContact = member?.role === "user";
  const listPath = workspacePath(slug, `${isContact ? "contacts" : "members"}`);
  const listLabel = t(isContact ? "sidebar.contacts" : "sidebar.members");

  useEffect(() => {
    if (!workspaceSlug || !userId) return;
    getMemberDetail(workspaceSlug, userId)
      .then((m) => { setMember(m); setFirstName(m.firstName); setLastName(m.lastName); setEmail(m.email); })
      .catch(() => setFailed(true));
    listOrganizations(workspaceSlug, { silent: true }).then(setOrganizations).catch(() => setOrganizations([]));
  }, [workspaceSlug, userId]);

  const nameDirty = !!member && (firstName.trim() !== member.firstName || lastName.trim() !== member.lastName);
  const emailDirty = !!member && email.trim().toLowerCase() !== member.email.toLowerCase();
  useUnsavedChanges(nameDirty || emailDirty);

  if (!member || !userId) {
    return <PersonPageLayout backTo={listPath} backLabel={listLabel} identity={null} tabs={[]} failed={failed} />;
  }

  const isMe = me?.id === userId;
  const amSystemAdmin = !!me?.isSystemAdmin;
  // Only a system admin changes, suspends or removes an admin of the workspace
  const canTouchAdmin = member.role !== "admin" || amSystemAdmin;
  const roles = (amSystemAdmin ? [...ROLES] : ROLES.filter((r) => r !== "admin")) as string[];
  const update = (change: Partial<MemberDetail>) => setMember((m) => (m ? { ...m, ...change } : m));
  const changed = () => { if (isMe) notifyMembershipChanged(slug); };

  const lockText = (reason: PersonLockReason | null) => reason && t(`person.lock.${reason}`).replace("{name}", member.firstName || member.email);

  const badges = [
    ...(member.role === "user" && member.autoCreated ? [] : [{ label: tEnum("role", member.role), color: roleColor(member.role) }]),
    ...(member.suspended ? [{ label: t("person.suspended"), color: "red" as const }] : []),
    ...(member.autoCreated ? [{ label: t("person.contact"), color: "gray" as const, title: t("person.contactHint") }] : []),
    ...(member.emailsDisabled ? [{ label: t("admin.noEmails"), color: "orange" as const }] : []),
    ...(member.isSystemAdmin ? [{ label: t("admin.systemAdmin"), color: "primary" as const }] : []),
  ];

  const identity = (
    <PersonHeader
      userId={userId}
      firstName={member.firstName}
      lastName={member.lastName}
      email={member.email}
      avatarUrl={member.avatarUrl}
      team={isTeamRole(member.role)}
      badges={badges}
    />
  );

  const facts = [
    { label: t("person.memberSince"), value: member.joinedAt ? formatDate(member.joinedAt) : "—" },
    { label: t("person.signedUp"), value: <SignupOrigin method={member.signupMethod} source={member.signupSource} createdAt={null} /> },
    { label: t("memberEdit.workspaces"), value: member.otherWorkspaces > 0 ? t("memberEdit.otherWorkspaces").replace("{count}", String(member.otherWorkspaces)) : t("person.onlyHere") },
  ];

  // On the whole person: suspend or let back in, and the rest in the menu
  const suspendLocked = isMe ? t("person.notYourself") : !canTouchAdmin ? t("person.adminLocked") : null;
  const actions = (
    <>
      <Button
        size="xs"
        color="light"
        disabled={!!suspendLocked}
        loading={statusOf("suspended") === "saving"}
        onClick={() => (member.suspended
          ? save("suspended", async () => update({ suspended: await setMemberSuspended(slug, userId, false) }))
          : setConfirm("suspend"))}
      >
        <span className={member.suspended ? undefined : "text-red-700 dark:text-red-400"}>{member.suspended ? t("person.resume") : t("person.suspend")}</span>
      </Button>
      <ActionMenu
        label={t("common.moreActions")}
        items={[
          ...(can(P.REPORT_VIEW) && !isContact ? [{ label: t("members.viewStats"), onClick: () => navigate(workspacePath(slug, `stats/${userId}`)) }] : []),
          // What is the person's own account: under the same rule as their profile
          ...(member.lockReason === null && !isMe ? [
            { label: t("person.sendReset"), onClick: () => setConfirm("reset") },
            { label: t("person.revokeSessions"), onClick: () => setConfirm("sessions") },
          ] : []),
          { label: t("members.remove"), danger: true, disabled: !canTouchAdmin, onClick: () => setConfirm("remove") },
        ]}
      />
      {suspendLocked && <p className="basis-full text-xs text-muted">{suspendLocked}</p>}
    </>
  );

  const emailReason = member.emailsDisabledReason;

  return (
    <>
    <PersonPageLayout
      backTo={listPath}
      backLabel={listLabel}
      identity={identity}
      facts={facts}
      actions={actions}
      banner={member.suspended ? <p role="status" className="mb-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-300">{t("person.suspendedBanner")}</p> : undefined}
      tabs={[
        { id: "access", label: t("person.tabAccess"), content: (<>
      <SettingCard title={t("memberEdit.inWorkspace")}>
        <SettingRow
          label={t("members.role")}
          status={statusOf("role")}
          hint={!canTouchAdmin ? t("person.roleLocked") : isMe ? t("person.ownRole") : undefined}
        >
          {canTouchAdmin ? (
            <div className="w-full sm:w-56">
              <Select
                options={roles}
                label={(r) => tEnum("role", r)}
                value={(r) => r === member.role}
                disabled={statusOf("role") === "saving"}
                onChange={(r) => {
                  const before = member.role;
                  update({ role: r });
                  save("role", async () => { await changeMemberRole(slug, userId, r); changed(); }, () => update({ role: before }));
                }}
              />
            </div>
          ) : <span className="text-sm text-heading">{tEnum("role", member.role)}</span>}
        </SettingRow>

        <SettingRow label={t("memberEdit.organization")} status={statusOf("organization")}>
          {organizations && organizations.length === 0 ? (
            <span className="text-sm text-muted">
              {t("person.noOrganizations")}{" "}
              <Link to={workspacePath(slug, `organizations`)} className="text-primary hover:underline">{t("person.createOrganization")}</Link>
            </span>
          ) : (
            <div className="w-full sm:w-56">
              <Select
                options={[null, ...(organizations ?? [])] as (Organization | null)[]}
                label={(o) => o?.name ?? t("memberEdit.noOrganization")}
                value={(o) => (o?.id ?? null) === member.organizationId}
                disabled={statusOf("organization") === "saving" || !organizations}
                onChange={(o) => {
                  const before = member.organizationId;
                  update({ organizationId: o?.id ?? null });
                  save("organization", () => updateMemberOrganization(slug, userId, o?.id ?? null), () => update({ organizationId: before }));
                }}
              />
            </div>
          )}
        </SettingRow>

      </SettingCard>
      <PersonNotesCard
        value={member.notes}
        status={statusOf("notes")}
        onSave={(notes) => save("notes", async () => update({ notes: await updateMemberNotes(slug, userId, notes) }))}
      />
        </>) },
        { id: "profile", label: t("person.profile"), content: (
      <SettingCard title={t("person.profile")} lock={lockText(member.lockReason)}>
        {member.canEditName ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
            <FormInput label={t("admin.firstName")}><Input value={firstName} onChange={setFirstName} size="sm" /></FormInput>
            <FormInput label={t("admin.lastName")}><Input value={lastName} onChange={setLastName} size="sm" /></FormInput>
          </div>
        ) : (
          <ReadOnlyField label={t("settings.name")} value={`${member.firstName} ${member.lastName}`.trim() || "—"} />
        )}
        {member.lockReason === null ? (
          <FormInput label={t("person.loginEmail")}><Input type="email" value={email} onChange={setEmail} size="sm" /></FormInput>
        ) : (
          <ReadOnlyField label={t("person.loginEmail")} value={member.email} />
        )}
        {!member.canEditName && member.lockReason === null && (
          <p className="text-xs text-muted -mt-1 mb-2">{t("person.nameLocked")}</p>
        )}
        {(nameDirty || emailDirty) && (
          <div className="flex justify-end gap-2 mt-2">
            <Button size="xs" color="light" onClick={() => { setFirstName(member.firstName); setLastName(member.lastName); setEmail(member.email); }}>{t("admin.cancel")}</Button>
            <Button
              size="xs"
              color="primary"
              loading={statusOf("profile") === "saving"}
              disabled={(nameDirty && !firstName.trim()) || (emailDirty && !EMAIL.test(email.trim()))}
              onClick={() => {
                if (emailDirty) { setConfirm("email"); return; }
                save("profile", async () => {
                  await updateContactName(slug, userId, firstName.trim(), lastName.trim());
                  update({ firstName: firstName.trim(), lastName: lastName.trim() });
                });
              }}
            >
              {t("settings.save")}
            </Button>
          </div>
        )}
      </SettingCard>
        ) },
        { id: "tickets", label: t("person.tabTickets"), content: <PersonTicketsCard slug={slug} userId={userId} by={isContact ? "reporter" : "assignee"} /> },
        { id: "notifications", label: t("person.tabNotifications"), content: isContact ? (
      <CustomerEmailsCard
        allStopped={member.emailsDisabled}
        stoppedBy={emailReason && (emailReason.by === "rule"
          ? <>{t("person.stoppedByRule")}{" "}<Link to={workspacePath(slug, `email-rules`)} className="text-primary hover:underline">{emailReason.ruleName}</Link></>
          : t("person.stoppedBy").replace("{name}", emailReason.userName))}
        muted={member.mutedCustomerNotices}
        status={statusOf("emails")}
        onAllChange={(send) => {
          const before = { emailsDisabled: member.emailsDisabled, emailsDisabledReason: member.emailsDisabledReason };
          update({ emailsDisabled: !send });
          save("emails", async () => update(await setContactEmailsDisabled(slug, userId, !send)), () => update(before));
        }}
        onKindChange={(kind, send) => {
          const before = member.mutedCustomerNotices;
          const muted = send ? before.filter((k) => k !== kind) : [...before, kind];
          update({ mutedCustomerNotices: muted });
          save("emails", async () => update({ mutedCustomerNotices: await setMemberCustomerEmails(slug, userId, muted) }), () => update({ mutedCustomerNotices: before }));
        }}
      />
        ) : (
      <PersonNotificationsCard base={`/workspaces/${slug}/members/${userId}`} editable={member.lockReason === null} lock={lockText(member.lockReason)} />
        ) },
        { id: "preferences", label: t("settings.preferences"), content: (
      <SettingCard title={t("settings.preferences")} lock={lockText(member.lockReason)}>
        <UserPreferencesEditor
          value={member.preferences}
          editable={member.canEditPreferences}
          statusOf={statusOf}
          onChange={(field, change) => {
            const before = member.preferences;
            update({ preferences: { ...before, ...change } });
            save(field, async () => update({ preferences: await updateMemberPreferences(slug, userId, change) }), () => update({ preferences: before }));
          }}
        />
      </SettingCard>
        ) },
      ]}
    />

      {confirm === "email" && (
        <ConfirmModal
          title={t("person.changeEmailTitle")}
          message={t("person.changeEmailMessage").replace("{old}", member.email).replace("{new}", email.trim().toLowerCase())}
          confirmLabel={t("person.changeEmail")}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            save("profile", async () => {
              if (nameDirty) await updateContactName(slug, userId, firstName.trim(), lastName.trim());
              const saved = await changeMemberEmail(slug, userId, email.trim());
              update({ email: saved, ...(nameDirty ? { firstName: firstName.trim(), lastName: lastName.trim() } : {}) });
              setEmail(saved);
            });
          }}
        />
      )}
      {confirm === "suspend" && (
        <ConfirmModal
          title={t("person.suspendTitle").replace("{name}", `${member.firstName} ${member.lastName}`.trim() || member.email)}
          message={t("person.suspendHint")}
          confirmLabel={t("person.suspend")}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            save("suspended", async () => update({ suspended: await setMemberSuspended(slug, userId, true) }));
          }}
        />
      )}
      {confirm === "reset" && (
        <ConfirmModal
          title={t("person.sendReset")}
          message={t("person.sendResetMessage").replace("{email}", member.email)}
          confirmLabel={t("person.sendResetConfirm")}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            save("reset", async () => { if (await sendMemberPasswordReset(slug, userId)) toast.success(t("person.resetSent")); else toast.error(t("person.resetNotSent")); });
          }}
        />
      )}
      {confirm === "sessions" && (
        <ConfirmModal
          title={t("person.revokeSessions")}
          message={t("person.revokeSessionsMessage").replace("{name}", `${member.firstName} ${member.lastName}`.trim() || member.email)}
          confirmLabel={t("person.revokeSessionsConfirm")}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            save("sessions", async () => { await revokeMemberSessions(slug, userId); toast.success(t("person.sessionsRevoked")); });
          }}
        />
      )}
      {confirm === "remove" && (
        <ConfirmModal
          title={t("person.removeTitle").replace("{name}", `${member.firstName} ${member.lastName}`.trim() || member.email)}
          message={t("person.removeHint")}
          confirmLabel={t("members.remove")}
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            setConfirm(null);
            try {
              await removeMember(slug, userId);
              toast.success(t("members.removed"));
              if (isMe) notifyMembershipChanged(slug);
              navigate(listPath);
            } catch { toast.error(t("members.removeError")); }
          }}
        />
      )}
    </>
  );
}

/** Translations, and dates in the viewer's format. */
function useTranslationWithDate() {
  const translation = useTranslation();
  const formatDate = useFormatDate();
  return { ...translation, formatDate };
}
