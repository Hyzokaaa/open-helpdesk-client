import { forwardRef } from "react";
import { Link } from "react-router";
import useTranslation from "@modules/app/i18n/useTranslation";
import SearchMultiSelect, { type SearchMultiSelectHandle } from "@modules/app/modules/ui/components/SearchMultiSelect/SearchMultiSelect";
import { STAFF_LOOKUP_LIMIT, lookupStaff, type StaffLookupItem } from "@modules/workspace/services/workspace.service";
import { canBeDepartmentAgent } from "../domain/department-agents";
import { workspacePath } from "@modules/workspace/domain/workspace-path";

/**
 * An agent as the chips show it: from the department (with their role now, null if they left the
 * workspace) or from the search.
 */
export type DepartmentAgentChoice = Pick<StaffLookupItem, "userId" | "firstName" | "lastName">
  & { email?: string; role?: string | null; avatarUrl?: string | null };

interface Props {
  workspaceSlug: string;
  /** The agents chosen, in the order they were added. */
  value: DepartmentAgentChoice[];
  onChange: (agents: DepartmentAgentChoice[]) => void;
  /** A system admin off the team: offered to join from the list, and then added. */
  join?: { label: string; onJoin: () => void; joining?: boolean };
  canInvite?: boolean;
  /** Who can be chosen, said under the list; the department's wording when left out. */
  onlyStaffText?: string;
}

export type AgentMultiSelectHandle = SearchMultiSelectHandle;

const fullName = (m: { firstName: string; lastName: string }) => `${m.firstName} ${m.lastName}`.trim();

/**
 * Picks several agents with a search, as chips. Opening it lists the first of the team by name and
 * typing narrows it on the server, so a team of any size works the same.
 */
const AgentMultiSelect = forwardRef<AgentMultiSelectHandle, Props>(function AgentMultiSelect(
  { workspaceSlug, value, onChange, join, canInvite, onlyStaffText },
  ref,
) {
  const { t, tEnum } = useTranslation();
  return (
    <SearchMultiSelect<DepartmentAgentChoice>
      ref={ref}
      value={value}
      onChange={onChange}
      // The team as the server finds it
      search={(query) => lookupStaff(workspaceSlug, query)}
      getId={(agent) => agent.userId}
      getLabel={(agent) => fullName(agent) || agent.email || agent.userId}
      // Still in the workspace but with the User role now (someone who left keeps a plain chip)
      chipWarning={(agent) => (typeof agent.role === "string" && !canBeDepartmentAgent(agent.role) ? t("departments.notTeamAnymore") : null)}
      renderOption={(m) => (
        <span className="min-w-0">
          <span className="block text-sm text-heading truncate">{fullName(m)}</span>
          <span className="block text-xs text-muted truncate">{m.email} · {tEnum("role", m.role ?? "agent")}</span>
        </span>
      )}
      label={t("departments.agents")}
      placeholder={t("departments.searchAgents")}
      chosenLabel={t("departments.selectedAgents")}
      addedText={t("departments.agentAddedNamed")}
      removedText={t("departments.agentRemovedNamed")}
      removeText={t("departments.removeAgentNamed")}
      footer={({ query, loading, results }) => (
        <>
          {join && (
            <p className="text-muted">
              {join.label}{" "}
              <button type="button" onClick={join.onJoin} disabled={join.joining} className="text-primary hover:underline cursor-pointer font-body-medium">
                {t("departments.joinAndAdd")}
              </button>
            </p>
          )}
          {!loading && !query && results.length >= STAFF_LOOKUP_LIMIT && (
            <p className="text-muted">{t("departments.typeForMore")}</p>
          )}
          {!loading && !!query && results.length === 0 && (
            <p className="text-muted">
              {onlyStaffText ?? t("departments.onlyTeam")}{" "}
              <Link to={workspacePath(workspaceSlug, `members`)} className="text-primary hover:underline">{t("departments.changeRoleInMembers")}</Link>
            </p>
          )}
          {canInvite && (
            <p className="text-muted">
              {t("departments.someoneMissing")}{" "}
              <Link to={workspacePath(workspaceSlug, `invitations`)} className="text-primary hover:underline">{t("departments.inviteMember")}</Link>
            </p>
          )}
        </>
      )}
    />
  );
});

export default AgentMultiSelect;
