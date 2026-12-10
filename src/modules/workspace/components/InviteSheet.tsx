import { describeEmailFailures } from "../domain/invitation-email";
import { showEmailFailure } from "./EmailFailureNotice";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Select from "@modules/app/modules/ui/components/Select/Select";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import { createInvitationBatch, InvitationItem, listInvitations } from "../services/invitation.service";
import { resendInvitationAndNotify } from "./resend-invitation";
import { getEmailSender } from "../services/email-sender.service";
import { getWorkspace } from "../services/workspace.service";
import usePermissions from "../hooks/usePermissions";
import useExtensions from "@modules/app/extensions/useExtensions";
import useTranslation from "@modules/app/i18n/useTranslation";
import useConfig from "@modules/app/hooks/useConfig";
import useUser from "@modules/user/hooks/useUser";
import { invitableRoles } from "../domain/invitable-roles";
import { isValidEmail } from "@modules/shared/domain/is-valid-email";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
interface InviteRow {
  email: string;
  role: string;
  /** Why the server refused it on sending: already-member, already-invited. */
  code?: string;
  /** The server's own words, for a refusal without a code. */
  error?: string;
}

interface Props {
  workspaceSlug: string;
  onClose: () => void;
  onSent?: () => void;
  fixedRole?: string;
}

export default function InviteSheet({ workspaceSlug, onClose, onSent, fixedRole }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { emailConfigured } = useConfig();
  const { getAgentLimit } = useExtensions();
  const { user } = useUser();
  const defaultRole = fixedRole ?? "agent";
  // `code`: why the server refused the row when it was sent, until its email is changed
  const [rows, setRows] = useState<InviteRow[]>([{ email: "", role: defaultRole }]);
  const [sending, setSending] = useState(false);
  const { role: myRole } = usePermissions(workspaceSlug);
  const [pendingInvitations, setPendingInvitations] = useState<InvitationItem[]>([]);
  const [agentSlots, setAgentSlots] = useState<number | null>(null);
  const [hasWorkspaceSender, setHasWorkspaceSender] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(true);

  const canSendEmail = emailConfigured || hasWorkspaceSender;

  useEffect(() => {
    const isAgent = (role: string) => role === "admin" || role === "agent";

    const load = async () => {
      const [workspace, inv] = await Promise.all([
        getWorkspace(workspaceSlug),
        listInvitations(workspaceSlug),
        getEmailSender(workspaceSlug).then((s) => setHasWorkspaceSender(!!s)).catch(() => {}).finally(() => setCheckingEmail(false)),
      ]);
      // An expired invitation no longer holds the email: inviting it again replaces it
      const now = Date.now();
      setPendingInvitations(inv.filter((i) => new Date(i.expiresAt).getTime() > now));

      try {
        const limit = await getAgentLimit();
        if (limit !== null) {
          const counts = workspace.memberCounts;
          const agentMembers = counts ? counts.admin + counts.agent : 0;
          const pendingAgents = inv.filter((i) => isAgent(i.role) && new Date(i.expiresAt).getTime() > Date.now()).length;
          setAgentSlots(limit - agentMembers - pendingAgents);
        }
      } catch {}
    };

    load();
  }, [workspaceSlug]);

  const roleOptions = invitableRoles(myRole ?? undefined, !!user?.isSystemAdmin);

  const pendingEmails = useMemo(
    () => new Set(pendingInvitations.map((i) => i.email.toLowerCase())),
    [pendingInvitations],
  );

  const updateRow = (index: number, field: "email" | "role", value: string) => {
    // A new email is a new question for the server
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value, ...(field === "email" && { code: undefined, error: undefined }) } : r)));
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  // The email already holds a live invitation: sending it again is what the inviter wanted
  const [resendingIndex, setResendingIndex] = useState<number | null>(null);
  const resendPending = async (index: number) => {
    const invitation = pendingInvitations.find((p) => p.email.toLowerCase() === rows[index].email.trim().toLowerCase());
    if (!invitation) return;
    setResendingIndex(index);
    try {
      await resendInvitationAndNotify(workspaceSlug, invitation, t);
      const remaining = rows.filter((_, i) => i !== index);
      if (remaining.some((r) => r.email.trim())) {
        setRows(remaining);
      } else {
        onSent?.();
        onClose();
      }
    } catch (err: any) {
      if (!err?.handled) toast.error(err?.message || t("invitations.sendError"));
    } finally {
      setResendingIndex(null);
    }
  };

  const addRow = () => {
    setRows((prev) => [...prev, { email: "", role: defaultRole }]);
  };

  const validRows = rows.filter((r) => r.email.trim());

  const getRowError = (email: string, index: number): string | null => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    if (!isValidEmail(normalized)) return t("invitations.invalidEmail");
    // Whether they are already in the workspace only the server knows: it says so on sending
    const refused = rows[index];
    if (refused?.code === "already-member") return t("invitations.alreadyMember");
    if (pendingEmails.has(normalized) || refused?.code === "already-invited") return t("invitations.alreadyInvited");
    if (refused?.error) return refused.error;
    const seen = validRows.slice(0, index).map((r) => r.email.trim().toLowerCase());
    if (seen.includes(normalized)) return t("invitations.duplicateEmail");
    return null;
  };

  const newAgentCount = validRows.filter((r) => r.role === "admin" || r.role === "agent").length;
  const exceedsLimit = agentSlots !== null && newAgentCount > agentSlots;
  const hasErrors = rows.some((r, i) => getRowError(r.email, i) !== null);
  const canSubmit = validRows.length > 0 && !hasErrors && !exceedsLimit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    try {
      const results = await createInvitationBatch(
        workspaceSlug,
        validRows.map((r) => ({ email: r.email.trim(), role: r.role })),
      );
      const created = results.filter((r) => r.status === "sent");
      const emailed = created.filter((r) => r.emailSent).map((r) => r.email);
      const errors = results.filter((r) => r.status === "error");
      // A single invitation is named; several are counted, and the invitations page lists them
      if (emailed.length === 1) toast.success(t("invitations.sentTo").replace("{email}", emailed[0]));
      else if (emailed.length > 1) toast.success(t("invitations.sentMany").replace("{count}", String(emailed.length)));
      // Created but not emailed: who, and why, so the inviter knows what to fix besides sharing the link
      const notEmailed = created.filter((r) => !r.emailSent);
      const failures = notEmailed.filter((r) => r.emailFailure).map((r) => ({ ...r.emailFailure!, email: r.email }));
      for (const message of describeEmailFailures(failures, t)) showEmailFailure(message, t);
      const unexplained = notEmailed.filter((r) => !r.emailFailure).map((r) => r.email);
      if (unexplained.length > 0) toast.success(t("invitations.createdNotSent"));
      if (created.length > 0) onSent?.();
      if (errors.length === 0) {
        if (created.length > 0) onClose();
      } else {
        // Only the refused rows stay, each with why; those sent are done
        setRows(validRows.flatMap((row, i) => {
          const result = results[i];
          return result?.status === "error" ? [{ ...row, code: result.code, error: result.code ? undefined : result.error }] : [];
        }));
        if (errors.some((r) => r.code === "already-invited")) {
          listInvitations(workspaceSlug).then((inv) => setPendingInvitations(inv.filter((i) => new Date(i.expiresAt).getTime() > Date.now()))).catch(() => {});
        }
      }
    } catch (err: any) {
      if (!err?.handled) toast.error(t("invitations.sendError"));
    }
    setSending(false);
  };

  return (
    <Sheet closeLabel={t("common.close")} onClose={onClose}>
      <div className="w-full">
        <h2 className="text-lg font-body-bold text-heading mb-3">{t("invitations.invite")}</h2>

        {!checkingEmail && !canSendEmail && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg dark:bg-amber-900/20 dark:border-amber-800/40">
            <p className="text-xs text-amber-800 dark:text-amber-300">
              {t("invitations.noEmailInfo")}
              {" "}
              <button
                type="button"
                className="underline font-body-semibold hover:opacity-80 cursor-pointer"
                onClick={() => { onClose(); navigate(workspacePath(workspaceSlug, `settings/email?sheet=default-sender`)); }}
              >{t("invitations.configureEmail")}</button>
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="space-y-3">
            {rows.map((row, i) => {
              const error = getRowError(row.email, i);
              return (
                <div key={i}>
                  <div className="flex gap-3 items-end">
                    <FormInput label={i === 0 ? t("invitations.email") : undefined} required className="flex-[3] !mb-0">
                      <Input
                        type="email"
                        placeholder="user@example.com"
                        value={row.email}
                        onChange={(v) => updateRow(i, "email", v)}
                      />
                    </FormInput>
                    {!fixedRole && (
                      <FormInput label={i === 0 ? t("members.role") : undefined} required className="flex-1 !mb-0">
                        <Select
                          options={roleOptions}
                          label={(r) => r}
                          value={(r) => r === row.role}
                          onChange={(r) => updateRow(i, "role", r)}
                        />
                      </FormInput>
                    )}
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRow(i)}
                        className="w-8 h-8 flex items-center justify-center text-muted hover:text-danger transition-colors cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {error && (
                    <p className="text-exs text-danger mt-1">
                      {error}
                      {error === t("invitations.alreadyInvited") && (
                        <>
                          {" · "}
                          <button
                            type="button"
                            onClick={() => resendPending(i)}
                            disabled={resendingIndex !== null}
                            className="text-primary font-body-semibold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-default"
                          >
                            {resendingIndex === i ? t("invitations.resending") : t("invitations.resend")}
                          </button>
                        </>
                      )}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {exceedsLimit && (
            <p className="text-exs text-danger mt-3">
              {t("invitations.agentLimitExceeded").replace("{slots}", String(Math.max(0, agentSlots ?? 0)))}
            </p>
          )}

          <button
            type="button"
            onClick={addRow}
            className="w-full mt-3 py-2 border-2 border-dashed border-border-input rounded-lg text-xs font-body-medium text-muted hover:text-primary hover:border-primary/30 transition-colors cursor-pointer"
          >
            + {t("invitations.addAnother")}
          </button>

          <div className="flex justify-end gap-2 mt-6">
            <Button size="sm" color="light" onClick={onClose}>
              {t("members.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={sending} disabled={!canSubmit}>
              {validRows.length > 1
                ? t(canSendEmail ? "invitations.sendMany" : "invitations.createMany").replace("{count}", String(validRows.length))
                : t(canSendEmail ? "invitations.send" : "invitations.createInvitation")}
            </Button>
          </div>
        </form>
      </div>
    </Sheet>
  );
}
