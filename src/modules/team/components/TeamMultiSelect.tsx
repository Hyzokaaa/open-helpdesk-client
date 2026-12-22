import { forwardRef } from "react";
import useTranslation from "@modules/app/i18n/useTranslation";
import SearchMultiSelect, { type SearchMultiSelectHandle } from "@modules/app/modules/ui/components/SearchMultiSelect/SearchMultiSelect";
import { teamHasAgents } from "../domain/team-agents";
import { TeamGlyph } from "./TeamIcon";

/** A team as it is chosen: its name, and how many of the staff are in it when known. */
export interface TeamChoice {
  id: string;
  name: string;
  agentCount?: number;
}

/** How many suggestions are listed before typing: the rest are found by name. */
export const TEAM_SUGGESTIONS = 20;

/** The teams whose name holds what is typed, the first ones when nothing is; by name. */
export function matchingTeams<T extends TeamChoice>(teams: readonly T[], query: string, limit = TEAM_SUGGESTIONS): T[] {
  const text = query.trim().toLocaleLowerCase();
  return teams
    .filter((team) => !text || team.name.toLocaleLowerCase().includes(text))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, limit);
}

interface Props {
  /** Every team of the workspace, as the list of teams gives them. */
  teams: readonly TeamChoice[];
  value: TeamChoice[];
  onChange: (teams: TeamChoice[]) => void;
  /** Teams with nobody of the staff in them can be chosen (a department's teams); otherwise shown but not choosable. */
  allowEmpty?: boolean;
}

/**
 * Picks several teams with a search, as the agents are picked: the first ones on opening, the rest
 * by typing their name, so any number of teams works the same. An empty team says so.
 */
const TeamMultiSelect = forwardRef<SearchMultiSelectHandle, Props>(function TeamMultiSelect({ teams, value, onChange, allowEmpty = false }, ref) {
  const { t } = useTranslation();
  return (
    <SearchMultiSelect<TeamChoice>
      ref={ref}
      value={value}
      onChange={onChange}
      // The teams are at hand: no wait after typing
      search={async (query) => matchingTeams(teams, query)}
      debounceMs={0}
      getId={(team) => team.id}
      getLabel={(team) => team.name}
      isDisabled={allowEmpty ? undefined : (team) => !teamHasAgents(team)}
      renderOption={(team) => (
        <span className="flex items-center gap-2 min-w-0 text-sm text-heading">
          <TeamGlyph className="size-4 shrink-0 text-muted" />
          <span className="truncate">{team.name}</span>
          {!teamHasAgents(team) && (
            <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-1.5 text-exs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">{t("teams.noAgentsChip")}</span>
          )}
        </span>
      )}
      label={t("ticketPicker.teams")}
      placeholder={t("teams.searchTeams")}
      chosenLabel={t("teams.selectedTeams")}
      addedText={t("teams.teamAddedNamed")}
      removedText={t("teams.teamRemovedNamed")}
      removeText={t("teams.removeTeamNamed")}
      footer={({ query, loading, results }) => (!loading && !query && teams.length > results.length
        ? <p className="text-muted">{t("teams.typeForMore")}</p>
        : null)}
    />
  );
});

export default TeamMultiSelect;
