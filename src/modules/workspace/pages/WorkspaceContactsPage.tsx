import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import {
  WorkspaceMember,
  listMembers,
  removeMember,
  setContactEmailsDisabled,
} from "../services/workspace.service";
import { Organization, listOrganizations } from "@modules/organization/services/organization.service";
import InviteSheet from "../components/InviteSheet";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import UserAvatar from "@modules/user/components/UserAvatar";

export default function WorkspaceContactsPage() {
  const { workspaceSlug } = useParams();
  const { can } = usePermissions(workspaceSlug);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [contacts, setContacts] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [removeMemberId, setRemoveMemberId] = useState<string | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [showInvite, setShowInvite] = useState(false);

  const canManage = can(P.WORKSPACE_MEMBERS_MANAGE);
  // A contact's page is a member's page: the same place to change everything about them
  const personPath = (userId: string) => `/dashboard/workspaces/${workspaceSlug}/members/${userId}`;

  const fetchContacts = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listMembers(workspaceSlug)
      .then((all) => setContacts(all.filter((m) => m.role === "user")))
      .catch(() => toast.error(t("contacts.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchContacts();
    if (workspaceSlug) listOrganizations(workspaceSlug).then(setOrgs).catch(() => {});
  }, [workspaceSlug]);

  /** Stops or resumes the emails to a contact, keeping the row as the server now has it. */
  const handleToggleEmails = async (m: WorkspaceMember) => {
    if (!workspaceSlug) return;
    try {
      const result = await setContactEmailsDisabled(workspaceSlug, m.userId, !m.emailsDisabled);
      setContacts((all) => all.map((c) => (c.userId === m.userId ? { ...c, ...result } : c)));
      toast.success(t(result.emailsDisabled ? "contacts.emailsStopped" : "contacts.emailsResumed"));
    } catch {
      toast.error(t("contacts.emailsError"));
    }
  };

  /** Who stopped the emails to a contact, said in a few words. */
  const noEmailsOrigin = (m: WorkspaceMember) => {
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

      {loading ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : contacts.length === 0 ? (
        <EmptyState bordered icon="contacts" title={t("emptyState.contacts.title")} description={t("emptyState.contacts.description")} />
      ) : (
        <div className="bg-surface border border-border-card rounded-lg overflow-hidden">
          <table className="w-full table-fixed">
            <thead>
              <tr className="border-b border-border-card bg-surface-hover">
                <th className="px-4 py-3 text-left text-xs font-body-semibold text-subtle uppercase w-[200px]">{t("admin.col.name")}</th>
                <th className="px-4 py-3 text-left text-xs font-body-semibold text-subtle uppercase">{t("admin.col.email")}</th>
                {orgs.length > 0 && <th className="px-4 py-3 text-left text-xs font-body-semibold text-subtle uppercase hidden md:table-cell">{t("ticketDetail.organization")}</th>}
                <th className="px-4 py-3 text-left text-xs font-body-semibold text-subtle uppercase w-[90px]">{t("contacts.origin")}</th>
                <th className="px-2 py-3 w-10" />
              </tr>
            </thead>
            <tbody>
              {contacts.map((m) => (
                <tr key={m.id} className="border-b border-border-row">
                  <td className="px-4 py-3 max-w-[200px]">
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
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-muted block truncate" title={m.email}>{m.email}</span>
                  </td>
                  {orgs.length > 0 && (
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className="text-sm text-muted">{m.organizationId ? orgs.find((o) => o.id === m.organizationId)?.name ?? "—" : "—"}</span>
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <StatusBadge
                      label={m.autoCreated ? t("contacts.fromEmail") : t("contacts.invited")}
                      color="gray"
                      size="xs"
                    />
                  </td>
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
            </tbody>
          </table>
        </div>
      )}


      {showInvite && workspaceSlug && (
        <InviteSheet
          workspaceSlug={workspaceSlug}
          fixedRole="user"
          onClose={() => setShowInvite(false)}
          // What was just invited shows on the invitations page, not here
          onSent={() => navigate(`/dashboard/workspaces/${workspaceSlug}/invitations`)}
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
