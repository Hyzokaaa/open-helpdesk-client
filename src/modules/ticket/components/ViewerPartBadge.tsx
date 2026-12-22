import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useMyTeamIds from "@modules/team/hooks/useMyTeamIds";
import useUser from "@modules/user/hooks/useUser";
import useTranslation from "@modules/app/i18n/useTranslation";
import { type TicketAssigneeView, viewerPart } from "../domain/ticket-assignees";

/**
 * Why a ticket of the list is the viewer's when it is not assigned to them by name: through a team
 * of theirs ("via Level 1"), or because they asked for it. Nothing when it is theirs directly.
 */
export default function ViewerPartBadge({ ticket }: { ticket: { assignees?: TicketAssigneeView[]; reporterId: string } }) {
  const { user } = useUser();
  const { t } = useTranslation();
  const workspaceSlug = useWorkspaceSlug();
  const myTeamIds = useMyTeamIds(workspaceSlug);
  const part = viewerPart(ticket, user?.id, myTeamIds);
  if (!part || part.kind === "direct") return null;
  const label = part.kind === "requester" ? t("tickets.youAsked") : t("tickets.viaTeam").replace("{team}", part.teams.join(", "));
  return <span className="block min-w-0 text-[10px] text-muted truncate" title={label}>{label}</span>;
}
