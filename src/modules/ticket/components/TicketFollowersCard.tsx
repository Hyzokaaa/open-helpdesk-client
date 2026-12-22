import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import type { CardMember } from "./MemberLink";
import MemberLink, { MemberCardTrigger } from "./MemberLink";
import TicketMemberPickerModal from "./TicketMemberPickerModal";
import { addParticipant, addTeamParticipant, listTeamParticipants, removeParticipant, removeTeamParticipant } from "../services/ticket.service";
import type { TicketTeamParticipant } from "../services/ticket.service";
import TicketAssigneesModal from "./TicketAssigneesModal";
import TeamBadge from "./TeamBadge";
import type { TicketParticipant } from "../services/ticket.service";
import { canRemoveFollower } from "../domain/can-remove-follower";

interface TicketFollowersCardProps {
  participants: TicketParticipant[];
  /** ticket.participants.manage, needed to add or remove anyone other than yourself */
  canManageFollowers: boolean;
  /** Admins, supervisors and whoever has the ticket: they choose its collaborators (internal notes). */
  canManageCollaborators?: boolean;
  currentUserId: string | undefined;
  workspaceSlug: string | undefined;
  ticketId: string | undefined;
  /** Already told about the ticket, so not offered as followers */
  reporterId?: string;
  /** The agents assigned directly: they already have it, so they are not offered as followers. */
  assigneeIds?: string[];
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
  canManageCollaborators = false,
  currentUserId,
  workspaceSlug,
  ticketId,
  reporterId,
  assigneeIds = [],
  fetchParticipants,
  t,
  members = [],
  getPerson,
  navigate = () => {},
}: TicketFollowersCardProps) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [pickingCollaborators, setPickingCollaborators] = useState(false);
  // The teams on it: following, or collaborating
  const [teams, setTeams] = useState<TicketTeamParticipant[]>([]);
  const loadTeams = useCallback(() => {
    if (!workspaceSlug || !ticketId) return;
    listTeamParticipants(workspaceSlug, ticketId).then(setTeams).catch(() => setTeams([]));
  }, [workspaceSlug, ticketId]);
  useEffect(() => { loadTeams(); }, [loadTeams, participants]);

  const removeTeam = async (team: TicketTeamParticipant) => {
    if (!workspaceSlug || !ticketId) return;
    try {
      await removeTeamParticipant(workspaceSlug, ticketId, team.teamId);
      toast.success(t("ticketDetail.teamRemoved").replace("{name}", team.name));
      loadTeams();
    } catch {
      toast.error(t("ticketDetail.followerRemoveError"));
    }
  };

  const addCollaborators = async (refs: { type: "agent" | "team"; id: string }[]) => {
    if (!workspaceSlug || !ticketId) return;
    try {
      for (const r of refs) {
        if (r.type === "agent") await addParticipant(workspaceSlug, ticketId, r.id, "collaborator");
        else await addTeamParticipant(workspaceSlug, ticketId, r.id, "collaborator");
      }
      toast.success(t(refs.length === 1 ? "ticketDetail.collaboratorAdded" : "ticketDetail.collaboratorsAdded"));
      fetchParticipants();
      loadTeams();
      setPickingCollaborators(false);
    } catch {
      toast.error(t("ticketDetail.followerAddError"));
    }
  };

  // Who has it or asked for it hears of everything already: shown as following too, they would look twice
  // on it (their row stays, so someone who stops having it still follows it). An agent who asked for it
  // and collaborates is shown: that is what lets them read its notes
  const shown = participants.filter((p) => !assigneeIds.includes(p.userId) && !(p.userId === reporterId && p.role !== "collaborator"));

  // The picker offers only the staff (following lets someone read the ticket), minus who already follows it
  const excluded = [reporterId, ...assigneeIds, ...participants.map((p) => p.userId)].filter((id): id is string => !!id);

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
          {t("ticketDetail.followers")} ({shown.length + teams.length})
        </p>
        <span className="flex items-center gap-3">
          {canManageCollaborators && (
            <button type="button" onClick={() => setPickingCollaborators(true)} className="text-exs text-primary hover:underline cursor-pointer whitespace-nowrap" title={`${t("ticketDetail.addCollaborator")}: ${t("ticketDetail.collaboratorHint")}`} aria-label={t("ticketDetail.addCollaborator")}>
              + {t("ticketDetail.collaboratorShort")}
            </button>
          )}
          {canManageFollowers && (
            <button type="button" onClick={() => setPicking(true)} className="text-exs text-primary hover:underline cursor-pointer whitespace-nowrap" title={t("ticketDetail.addFollower")} aria-label={t("ticketDetail.addFollower")}>
              + {t("ticketDetail.followerShort")}
            </button>
          )}
        </span>
      </div>
      {shown.length > 0 ? (
        <div className="space-y-1.5">
          {shown.map((p) => (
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
                  {p.role === "collaborator" && (
                    <span className="ml-1.5 text-exs text-amber-800 dark:text-amber-300" title={t("ticketDetail.collaboratorHint")}>{t("ticketDetail.collaboratingTeam")}</span>
                  )}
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
      ) : teams.length === 0 ? (
        <p className="text-exs text-muted">{t("ticketDetail.followerHint")}</p>
      ) : null}
      {teams.length > 0 && (
        <div className="space-y-1.5 mt-2">
          {teams.map((team) => (
            <div key={team.teamId} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 min-w-0">
                <TeamBadge name={team.name} />
                <span className="text-exs text-muted shrink-0" title={team.role === "collaborator" ? t("ticketDetail.collaboratorHint") : undefined}>
                  {t(team.role === "collaborator" ? "ticketDetail.collaboratingTeam" : "ticketDetail.followingTeam")}
                </span>
              </span>
              {(team.role === "collaborator" ? canManageCollaborators : canManageFollowers) && (
                <button type="button" onClick={() => removeTeam(team)} className="shrink-0 text-exs text-muted hover:text-danger cursor-pointer">
                  {t("ticketDetail.removeFollower")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {pickingCollaborators && workspaceSlug && (
        <TicketAssigneesModal
          workspaceSlug={workspaceSlug}
          current={[]}
          t={t}
          texts={{ title: t("ticketDetail.addCollaborator"), message: t("ticketDetail.collaboratorHint"), submit: t("ticketDetail.addCollaborator") }}
          onClose={() => setPickingCollaborators(false)}
          onSubmit={(refs) => addCollaborators(refs)}
        />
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
