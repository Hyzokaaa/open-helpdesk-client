import { useState } from "react";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import type { CardMember } from "./MemberLink";
import MemberLink, { MemberCardTrigger } from "./MemberLink";
import TicketMemberPickerModal from "./TicketMemberPickerModal";
import { addParticipant, removeParticipant } from "../services/ticket.service";
import type { TicketParticipant } from "../services/ticket.service";
import { canRemoveFollower } from "../domain/can-remove-follower";

interface TicketFollowersCardProps {
  participants: TicketParticipant[];
  /** ticket.participants.manage, needed to add or remove anyone other than yourself */
  canManageFollowers: boolean;
  currentUserId: string | undefined;
  workspaceSlug: string | undefined;
  ticketId: string | undefined;
  /** Already told about the ticket, so not offered as followers */
  reporterId?: string;
  assigneeId?: string | null;
  fetchParticipants: () => void;
  t: (key: any) => string;
  /** For the same hover card and stats link as the assignee and the reporter */
  members?: readonly CardMember[];
  getPerson?: (id: string) => { avatarUrl?: string | null; role?: string } | undefined;
  navigate?: (path: string) => void;
}

export default function TicketFollowersCard({
  participants,
  canManageFollowers,
  currentUserId,
  workspaceSlug,
  ticketId,
  reporterId,
  assigneeId,
  fetchParticipants,
  t,
  members = [],
  getPerson,
  navigate = () => {},
}: TicketFollowersCardProps) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  // The picker offers only the staff (following lets someone read the ticket), minus who already follows it
  const excluded = [reporterId, assigneeId, ...participants.map((p) => p.userId)].filter((id): id is string => !!id);

  const remove = async (p: TicketParticipant) => {
    if (!workspaceSlug || !ticketId) return;
    setRemoving(p.userId);
    try {
      await removeParticipant(workspaceSlug, ticketId, p.userId);
      toast.success(p.userId === currentUserId
        ? t("ticketDetail.youUnfollowed")
        : t("ticketDetail.followerRemoved").replace("{name}", `${p.firstName} ${p.lastName}`.trim()));
      fetchParticipants();
    } catch {
      toast.error(t("ticketDetail.followerRemoveError"));
    } finally {
      setRemoving(null);
    }
  };

  const add = async (userId: string | null, member?: { firstName: string; lastName: string } | null) => {
    if (!workspaceSlug || !ticketId || !userId) return;
    try {
      await addParticipant(workspaceSlug, ticketId, userId);
      toast.success(t("ticketDetail.followerAdded").replace("{name}", member ? `${member.firstName} ${member.lastName}`.trim() : ""));
      fetchParticipants();
      setPicking(false);
    } catch {
      toast.error(t("ticketDetail.followerAddError"));
    }
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-muted font-body-bold uppercase tracking-wider">
          {t("ticketDetail.followers")} ({participants.length})
        </p>
        {canManageFollowers && (
          <button type="button" onClick={() => setPicking(true)} className="text-exs text-primary hover:underline cursor-pointer">
            + {t("ticketDetail.addFollower")}
          </button>
        )}
      </div>
      {participants.length > 0 ? (
        <div className="space-y-1.5">
          {participants.map((p) => (
            <div key={p.id} className={`flex items-center justify-between gap-2 transition-opacity ${removing === p.userId ? "opacity-50" : ""}`}>
              <div data-card-anchor className="flex items-center gap-2 min-w-0">
                <MemberCardTrigger userId={p.userId} members={members} navigate={navigate} workspaceSlug={workspaceSlug} focusable={false} className="flex shrink-0 pr-2 -mr-2">
                  <UserAvatar avatarUrl={getPerson?.(p.userId)?.avatarUrl} userId={p.userId} firstName={p.firstName} lastName={p.lastName} team={isTeamRole(getPerson?.(p.userId)?.role)} size="xs" />
                </MemberCardTrigger>
                <span className="text-xs min-w-0">
                  <MemberLink
                    userId={p.userId}
                    members={members}
                    getMemberName={(id) => (id === p.userId ? `${p.firstName} ${p.lastName}` : id)}
                    navigate={navigate}
                    workspaceSlug={workspaceSlug}
                    align="left"
                  />
                </span>
              </div>
              {canRemoveFollower(p.userId, currentUserId, canManageFollowers) && (
                <button
                  type="button"
                  onClick={() => remove(p)}
                  disabled={removing !== null}
                  aria-label={t("ticketDetail.removeFollowerOf").replace("{name}", `${p.firstName} ${p.lastName}`.trim())}
                  className="shrink-0 text-exs text-muted hover:text-danger disabled:cursor-wait cursor-pointer"
                >
                  {t("ticketDetail.removeFollower")}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-exs text-muted">{t("ticketDetail.followerHint")}</p>
      )}
      {picking && (
        <TicketMemberPickerModal
          mode="follow"
          workspaceSlug={workspaceSlug ?? ""}
          excludeIds={excluded}
          currentUserId={currentUserId ?? ""}
          onSubmit={add}
          onClose={() => setPicking(false)}
          t={t}
        />
      )}
    </Card>
  );
}
