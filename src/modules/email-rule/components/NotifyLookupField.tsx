import { teamHasAgents } from "@modules/team/domain/team-agents";
import LookupField from "@modules/app/modules/ui/components/LookupField/LookupField";
import useTranslation from "@modules/app/i18n/useTranslation";
import UserAvatar from "@modules/user/components/UserAvatar";
import { StaffLookupItem, lookupStaff } from "@modules/workspace/services/workspace.service";
import { notifyItem } from "../domain/rule-actions";
import type { RuleOption } from "./RuleActionsEditor";

/** Somebody a rule can tell or assign to: an agent, a team or a whole department. */
export type NotifyChoice = { kind: "user"; person: StaffLookupItem } | { kind: "team" | "department"; id: string; name: string; noAgents?: boolean };

interface Props {
  workspaceSlug: string;
  teams: RuleOption[];
  /** None where only agents and teams can be chosen. */
  departments?: RuleOption[];
  /** Already chosen in this action, as "user:<id>", "team:<id>" and "department:<id>". */
  excludeIds: string[];
  onPick: (choice: NotifyChoice) => void;
  ariaLabel?: string;
  placeholder?: string;
  autoFocus?: boolean;
}

const idOf = (c: NotifyChoice) => notifyItem(c.kind === "user" ? { kind: "user", id: c.person.userId } : { kind: c.kind, id: c.id });

/**
 * Adds one more to tell: the agents are searched on the server and the teams and departments, being few, here;
 * the agents come first, then the teams and the departments that match.
 */
export default function NotifyLookupField({ workspaceSlug, teams, departments = [], excludeIds, onPick, ariaLabel, placeholder, autoFocus }: Props) {
  const { t } = useTranslation();
  const groupLabel = (kind: "team" | "department", name: string) => t(kind === "team" ? "emailRules.notifyTeamNamed" : "emailRules.notifyDepartment").replace("{name}", name);
  const label = (c: NotifyChoice) => c.kind === "user"
    ? `${c.person.firstName} ${c.person.lastName}`.trim() || c.person.email
    : groupLabel(c.kind, c.name);
  const search = async (q: string): Promise<NotifyChoice[]> => {
    const text = q.toLowerCase();
    const staff = await lookupStaff(workspaceSlug, q);
    return [
      ...staff.map((person): NotifyChoice => ({ kind: "user", person })),
      ...(["team", "department"] as const).flatMap((kind) => (kind === "team" ? teams : departments)
        .filter((g) => !text || groupLabel(kind, g.name).toLowerCase().includes(text))
        .map((g): NotifyChoice => ({ kind, id: g.id, name: g.name, ...(kind === "team" && !teamHasAgents(g) && { noAgents: true }) }))),
    ];
  };
  return (
    <LookupField<NotifyChoice>
      value={null}
      onChange={(c) => { if (c) onPick(c); }}
      search={search}
      getId={idOf}
      getLabel={label}
      excludeIds={excludeIds}
      placeholder={placeholder}
      ariaLabel={ariaLabel}
      autoFocus={autoFocus}
      suggestOnFocus
      // An empty team is shown, saying why it cannot be chosen, rather than missing
      isDisabled={(c) => c.kind !== "user" && !!c.noAgents}
      renderOption={(c) => c.kind === "user" ? (
        <span className="flex items-center gap-2.5">
          <UserAvatar avatarUrl={c.person.avatarUrl ?? null} userId={c.person.userId} firstName={c.person.firstName} lastName={c.person.lastName} team size="sm" />
          <span className="min-w-0">
            <span className="block text-sm text-body truncate">{label(c)}</span>
            <span className="block text-exs text-muted truncate">{c.person.email}</span>
          </span>
        </span>
      ) : (
        <span className="flex items-center gap-2 text-sm text-body">
          <span className="truncate">{label(c)}</span>
          {c.noAgents && <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-1.5 text-exs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">{t("teams.noAgentsChip")}</span>}
        </span>
      )}
    />
  );
}
