import { useRef, useState } from "react";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import useUser from "@modules/user/hooks/useUser";
import NotMemberHint from "@modules/workspace/components/NotMemberHint";
import StaffLookupField, { StaffChoice } from "@modules/workspace/components/StaffLookupField";
import PersonLookupField from "@modules/workspace/components/PersonLookupField";
import { isTeamRole } from "@modules/workspace/domain/team-role";

export type MemberPickerMode = "assign" | "transfer" | "follow";

interface Props {
  mode: MemberPickerMode;
  workspaceSlug: string;
  /** Excluded in transfer mode: you cannot transfer a ticket to yourself. */
  currentUserId: string;
  /** Who it is assigned to now, shown chosen. */
  initialTarget?: StaffChoice | null;
  /** Assign mode: offers "Unassign", so the ticket goes back to the queue. */
  allowUnassign?: boolean;
  /** People who cannot be picked (current followers). */
  excludeIds?: string[];
  /** The chosen person comes along, so the caller can name them without the member list. */
  onSubmit: (targetUserId: string | null, person?: StaffChoice | null) => void | Promise<void>;
  onClose: () => void;
  t: (key: any) => string;
}

const TEXTS: Record<MemberPickerMode, { title: string; message: string; submit: string }> = {
  assign: { title: "tickets.assignTitle", message: "tickets.assignMessage", submit: "tickets.assign" },
  transfer: { title: "tickets.transferTitle", message: "tickets.transferMessage", submit: "tickets.transfer" },
  follow: { title: "ticketDetail.addFollowerTitle", message: "ticketDetail.addFollowerMessage", submit: "ticketDetail.addFollower" },
};

/**
 * Picks someone of the staff to assign or transfer to, or anyone in the workspace to add as follower
 * (a contact too, with a warning that they will read the whole ticket); the server is asked as you type.
 */
export default function TicketMemberPickerModal({
  mode, workspaceSlug, currentUserId, initialTarget, allowUnassign, excludeIds = [], onSubmit, onClose, t,
}: Props) {
  const { user } = useUser();
  const [target, setTarget] = useState<StaffChoice | null>(initialTarget ?? null);
  const [saving, setSaving] = useState(false);
  const submitRef = useRef<HTMLButtonElement>(null);
  const texts = TEXTS[mode];
  const excluded = mode === "transfer" ? [...excludeIds, currentUserId] : excludeIds;
  // Choosing the current assignee again changes nothing
  const unchanged = !target || (mode === "assign" && target.userId === (initialTarget?.userId ?? null));

  const submit = async (targetUserId: string | null) => {
    setSaving(true);
    try { await onSubmit(targetUserId, targetUserId ? target : null); } finally { setSaving(false); }
  };

  return (
    <Sheet closeLabel={t("common.close")} size="sm" onClose={onClose}>
      <h3 className="text-base font-body-bold text-heading mb-1">{t(texts.title)}</h3>
      <p className="text-sm text-muted mb-4">{t(texts.message)}</p>
      {mode === "follow" ? (
        <PersonLookupField
          workspaceSlug={workspaceSlug}
          value={target}
          onChange={setTarget}
          excludeIds={excluded}
          ariaLabel={t(texts.title)}
          inline
          autoFocus={!initialTarget}
        />
      ) : (
        <StaffLookupField
          workspaceSlug={workspaceSlug}
          value={target}
          onChange={setTarget}
          excludeIds={excluded}
          placeholder={t("ticketDetail.selectAssignee")}
          ariaLabel={t(texts.title)}
          inline
          autoFocus={!initialTarget}
        />
      )}
      {/* The requester, assignee and followers are left out of the list, so a contact here is new to the ticket */}
      {mode === "follow" && target?.role && !isTeamRole(target.role) && (
        <p role="status" className="mt-2 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300">
          {t("ticketDetail.followerContactWarning").replace("{name}", `${target.firstName} ${target.lastName}`.trim())}
        </p>
      )}
      {/* A system admin off the team is missing here. Transferring to yourself is never offered, so no hint there. */}
      {mode !== "transfer" && (
        <NotMemberHint
          className="mt-2"
          // The confirm button is enabled on the next render, so focus it after that
          onJoined={() => {
            if (user) setTarget({ userId: user.id, firstName: user.firstName, lastName: user.lastName });
            requestAnimationFrame(() => submitRef.current?.focus());
          }}
        />
      )}
      <div className="flex flex-wrap gap-2 mt-4 justify-end">
        {mode === "assign" && allowUnassign && (
          <Button size="sm" color="light" className="mr-auto" disabled={saving} onClick={() => submit(null)}>{t("ticketDetail.unassign")}</Button>
        )}
        <Button size="sm" color="light" onClick={onClose}>{t("ticketDetail.cancel")}</Button>
        <Button ref={submitRef} size="sm" color="primary" disabled={unchanged || saving} onClick={() => target && submit(target.userId)}>
          {t(texts.submit)}
        </Button>
      </div>
    </Sheet>
  );
}
