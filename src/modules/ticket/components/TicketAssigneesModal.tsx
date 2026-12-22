import { useEffect, useState } from "react";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import AgentMultiSelect, { type DepartmentAgentChoice } from "@modules/department/components/AgentMultiSelect";
import { type Team, listTeams } from "@modules/team/services/team.service";
import TeamMultiSelect from "@modules/team/components/TeamMultiSelect";
import { type TicketAssigneeRef, type TicketAssigneeView, agentRef, sameAssigneeRefs, teamRef } from "../domain/ticket-assignees";

interface Props {
  workspaceSlug: string;
  /** Who it is assigned to now, named. */
  current: TicketAssigneeView[];
  /** Offers "Unassign": the ticket goes back to the queue. */
  allowUnassign?: boolean;
  /** The list chosen, and the same named, for whoever shows it before saving. */
  onSubmit: (assignees: TicketAssigneeRef[], named: TicketAssigneeView[]) => void | Promise<void>;
  onClose: () => void;
  t: (key: any) => string;
  /** Other wording than assigning (adding collaborators). */
  texts?: { title: string; message: string; submit: string };
}

/**
 * Chooses who a ticket is assigned to: several agents (searched as you type) and teams of the
 * workspace. Every member of a team assigned has the ticket.
 */
export default function TicketAssigneesModal({ workspaceSlug, current, allowUnassign, onSubmit, onClose, t, texts }: Props) {
  const [agents, setAgents] = useState<DepartmentAgentChoice[]>(
    current.flatMap((a) => (a.type === "agent" ? [{ userId: a.id, firstName: a.firstName ?? "", lastName: a.lastName ?? "", avatarUrl: a.avatarUrl ?? null }] : [])),
  );
  const [teamIds, setTeamIds] = useState<string[]>(current.filter((a) => a.type === "team").map((a) => a.id));
  const [teams, setTeams] = useState<Team[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listTeams(workspaceSlug, { silent: true }).then(setTeams).catch(() => setTeams([]));
  }, [workspaceSlug]);

  const chosen: TicketAssigneeRef[] = [...agents.map((a) => agentRef(a.userId)), ...teamIds.map(teamRef)];
  const before: TicketAssigneeRef[] = current.map((a) => ({ type: a.type, id: a.id }));
  const unchanged = sameAssigneeRefs(chosen, before);

  const named: TicketAssigneeView[] = [
    ...agents.map((a): TicketAssigneeView => ({ type: "agent", id: a.userId, firstName: a.firstName, lastName: a.lastName, avatarUrl: a.avatarUrl ?? null })),
    ...teamIds.map((id): TicketAssigneeView => ({ type: "team", id, name: teams.find((team) => team.id === id)?.name ?? teamNameIn(current, id) })),
  ];

  const submit = async (list: TicketAssigneeRef[]) => {
    setSaving(true);
    try { await onSubmit(list, list.length ? named : []); } finally { setSaving(false); }
  };

  return (
    <Sheet closeLabel={t("common.close")} size="sm" onClose={onClose}>
      <h3 className="text-base font-body-bold text-heading mb-1">{texts?.title ?? t("tickets.assignTitle")}</h3>
      <p className="text-sm text-muted mb-4">{texts?.message ?? t("tickets.assignMessage")}</p>

      <p className="text-xs text-muted font-body-bold uppercase tracking-wider mb-1.5">{t("ticketPicker.agents")}</p>
      <AgentMultiSelect workspaceSlug={workspaceSlug} value={agents} onChange={setAgents} />

      {teams.length > 0 && (
        <>
          <p className="text-xs text-muted font-body-bold uppercase tracking-wider mt-4 mb-1.5">{t("ticketPicker.teams")}</p>
          {/* Searched as the agents are: any number of teams works the same; an empty one says so */}
          <TeamMultiSelect
            teams={teams}
            value={teamIds.map((id) => teams.find((team) => team.id === id) ?? { id, name: teamNameIn(current, id) ?? "" })}
            onChange={(chosen) => setTeamIds(chosen.map((team) => team.id))}
          />
        </>
      )}

      <div className="flex flex-wrap gap-2 mt-6 justify-end">
        {allowUnassign && before.length > 0 && (
          <Button size="sm" color="light" className="mr-auto" disabled={saving} onClick={() => submit([])}>{t("ticketDetail.unassign")}</Button>
        )}
        <Button size="sm" color="light" onClick={onClose}>{t("ticketDetail.cancel")}</Button>
        <Button size="sm" color="primary" disabled={unchanged || saving || chosen.length === 0} onClick={() => submit(chosen)}>
          {texts?.submit ?? t("tickets.assign")}
        </Button>
      </div>
    </Sheet>
  );
}

/** A team's name as the ticket already carries it. */
function teamNameIn(list: TicketAssigneeView[], id: string): string | undefined {
  for (const a of list) if (a.type === "team" && a.id === id) return a.name;
  return undefined;
}
