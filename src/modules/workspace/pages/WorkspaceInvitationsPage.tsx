import { getWorkspace } from "../services/workspace.service";
import { resendInvitationAndNotify } from "../components/resend-invitation";
import { useEffect, useState } from "react";
import clsx from "clsx";

import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import InviteSheet from "../components/InviteSheet";
import {
  InvitationItem,
  listInvitations,
  cancelInvitation,
  getInvitationLink,
} from "../services/invitation.service";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import useConfig from "@modules/app/hooks/useConfig";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import LoadError from "@modules/app/modules/ui/components/LoadError/LoadError";
import NoPermission from "@modules/app/modules/ui/components/NoPermission/NoPermission";
import { isPermissionDenied } from "@modules/app/modules/http/domain/permission-denied";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";

/** The table's columns, in the order they show until the person moves them. */
const COLUMNS: TableColumn[] = [
  { key: "email", labelKey: "admin.col.email", hideable: false },
  { key: "role", labelKey: "admin.col.role" },
  { key: "expiresAt", labelKey: "invitations.expires" },
  { key: "sentAt", labelKey: "invitations.sentAt" },
];

export default function WorkspaceInvitationsPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { t, tEnum } = useTranslation();
  const formatDate = useFormatDate();
  const table = useTableLayout("workspace.invitations", COLUMNS);
  const { emailConfigured } = useConfig();
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [loading, setLoading] = useState(true);
  // The server refused the invitations to this person (403): no use trying again
  const [denied, setDenied] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [hasWorkspaceSender, setHasWorkspaceSender] = useState(false);

  useEffect(() => {
    if (workspaceSlug) {
      // Its settings are for its admins: whoever invites learns from the workspace whether it has its own sender
      getWorkspace(workspaceSlug, { silent: true }).then((w) => setHasWorkspaceSender(!!w.hasEmailSender)).catch(() => {});
    }
  }, [workspaceSlug]);

  const canSendEmail = emailConfigured || hasWorkspaceSender;

  const fetchInvitations = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listInvitations(workspaceSlug)
      .then((list) => { setInvitations(list); setDenied(false); setLoadFailed(false); })
      // Not an empty list: the page says why it has none
      .catch((err) => {
        if (isPermissionDenied(err)) setDenied(true);
        else setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchInvitations();
  }, [workspaceSlug]);

  const handleCancel = async () => {
    if (!workspaceSlug || !cancelId) return;
    try {
      await cancelInvitation(workspaceSlug, cancelId);
      setCancelId(null);
      fetchInvitations();
      toast.success(t("invitations.cancelled"));
    } catch {
      toast.error(t("invitations.cancelError"));
    }
  };

  const roleColor = (r: string) => {
    if (r === "admin") return "primary" as const;
    if (r === "agent") return "blue" as const;
    return "gray" as const;
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-body-bold text-heading">{t("invitations.pageTitle")}</h2>
        {!denied && !loadFailed && (
          <Button size="sm" onClick={() => setShowInvite(true)}>
            {t("invitations.invite")}
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : denied ? (
        <NoPermission message={t("invitations.noPermission")} />
      ) : loadFailed ? (
        <LoadError message={t("invitations.loadError")} onRetry={fetchInvitations} />
      ) : invitations.length === 0 ? (
        <EmptyState bordered icon="invitations" title={t("emptyState.invitations.title")} description={t("emptyState.invitations.description")} />
      ) : (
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
              {invitations.map((inv) => (
                <tr key={inv.id} className="border-b border-border-row">
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-3", col.className)}>
                      {col.key === "email" && <span className="text-sm font-body-semibold text-heading">{inv.email}</span>}
                      {col.key === "role" && <StatusBadge label={tEnum("role", inv.role)} color={roleColor(inv.role)} size="xs" />}
                      {col.key === "expiresAt" && (new Date(inv.expiresAt).getTime() <= Date.now() ? (
                        <span className="text-xs text-danger">{t("invitations.expired")} · {formatDate(inv.expiresAt)}</span>
                      ) : (
                        <span className="text-xs text-muted">{formatDate(inv.expiresAt)}</span>
                      ))}
                      {col.key === "sentAt" && (
                        <span className="text-xs text-muted" title={`${t("invitations.createdOn")} ${formatDate(inv.createdAt)}`}>{formatDate(inv.lastSentAt ?? inv.createdAt)}</span>
                      )}
                    </td>
                  ))}
                  <td className="px-2 py-3">
                    <ActionMenu label={t("common.moreActions")} items={[
                      {
                        label: t("invitations.copyLink"),
                        onClick: async () => {
                          try {
                            const link = await getInvitationLink(workspaceSlug!, inv.id);
                            await navigator.clipboard.writeText(link);
                            toast.success(t("invitations.linkCopied"));
                          } catch {
                            toast.error(t("invitations.sendError"));
                          }
                        },
                      },
                      {
                        // Without a mail server, resending still renews the invitation: the new link is copied instead
                        label: canSendEmail ? t("invitations.resend") : t("invitations.renewAndCopy"),
                        onClick: async () => {
                          try {
                            await resendInvitationAndNotify(workspaceSlug!, inv, t);
                            fetchInvitations();
                          } catch (err: any) {
                            if (!err?.handled) toast.error(err?.message || t("invitations.sendError"));
                          }
                        },
                      },
                      {
                        label: t("invitations.cancel"),
                        onClick: () => setCancelId(inv.id),
                        danger: true,
                      },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cancelId && (
        <ConfirmModal
          title={t("invitations.cancel")}
          message={t("common.confirmDeleteMessage")}
          confirmLabel={t("invitations.cancel")}
          danger
          onConfirm={handleCancel}
          onCancel={() => setCancelId(null)}
        />
      )}
      {showInvite && workspaceSlug && (
        <InviteSheet
          workspaceSlug={workspaceSlug}
          onClose={() => setShowInvite(false)}
          onSent={fetchInvitations}
        />
      )}
    </div>
  );
}
