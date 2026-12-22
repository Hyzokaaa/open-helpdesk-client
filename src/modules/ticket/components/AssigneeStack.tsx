import { TeamGlyph } from "@modules/team/components/TeamIcon";
import UserAvatar from "@modules/user/components/UserAvatar";
import { type TicketAssigneeView, assigneeName, teamsLabel } from "../domain/ticket-assignees";

const SHOWN = 3;

/**
 * Who a ticket is assigned to, as overlapping avatars: agents by their photo, teams by a group
 * icon, the first three and "+n" for the rest (and, when asked, the first team's name). Nothing when it has nobody.
 */
export default function AssigneeStack({ assignees, size = "sm", className, withTeamName = false }: {
  assignees: TicketAssigneeView[] | undefined;
  size?: "xs" | "sm";
  className?: string;
  /** Where nothing else names them (a list row, a board card): the first team's name after the avatars. */
  withTeamName?: boolean;
}) {
  const list = assignees ?? [];
  if (!list.length) return null;
  const rest = list.length - SHOWN;
  const teams = withTeamName ? teamsLabel(list) : null;
  const dim = size === "xs" ? "w-5 h-5" : "w-6 h-6";
  return (
    <span className={`flex items-center -space-x-1.5 shrink-0 ${className ?? ""}`} title={list.map(assigneeName).filter(Boolean).join(", ")}>
      {list.slice(0, SHOWN).map((a) => (
        <span key={`${a.type}:${a.id}`} className="rounded-full ring-2 ring-surface">
          {a.type === "agent" ? (
            <UserAvatar avatarUrl={a.avatarUrl} userId={a.id} firstName={a.firstName} lastName={a.lastName} team size={size} />
          ) : (
            <span className={`${dim} rounded-full bg-surface-hover border border-border-card text-muted flex items-center justify-center`} aria-label={assigneeName(a)}>
              <TeamGlyph className="w-4 h-4" />
            </span>
          )}
        </span>
      ))}
      {rest > 0 && (
        <span className={`${dim} rounded-full ring-2 ring-surface bg-surface-hover text-[10px] text-muted flex items-center justify-center`}>+{rest}</span>
      )}
      {/* Teams all look alike as icons: the first one by name, and how many more */}
      {teams && (
        <span className="!ml-1.5 inline-flex items-center gap-1 max-w-[7rem] text-[11px] text-muted">
          <span className="truncate">{teams.first}</span>
          {teams.more > 0 && <span className="shrink-0">+{teams.more}</span>}
        </span>
      )}
    </span>
  );
}
