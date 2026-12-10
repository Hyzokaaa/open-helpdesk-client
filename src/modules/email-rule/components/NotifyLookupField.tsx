import LookupField from "@modules/app/modules/ui/components/LookupField/LookupField";
import useTranslation from "@modules/app/i18n/useTranslation";
import UserAvatar from "@modules/user/components/UserAvatar";
import { StaffLookupItem, lookupStaff } from "@modules/workspace/services/workspace.service";
import { notifyItem } from "../domain/rule-actions";
import type { RuleOption } from "./RuleActionsEditor";

/** Somebody a rule can tell: one of the team, or a whole department. */
export type NotifyChoice = { kind: "user"; person: StaffLookupItem } | { kind: "department"; id: string; name: string };

interface Props {
  workspaceSlug: string;
  departments: RuleOption[];
  /** Already told by this action, as "user:<id>" and "department:<id>". */
  excludeIds: string[];
  onPick: (choice: NotifyChoice) => void;
  ariaLabel?: string;
  placeholder?: string;
  autoFocus?: boolean;
}

const idOf = (c: NotifyChoice) => notifyItem(c.kind === "user" ? { kind: "user", id: c.person.userId } : { kind: "department", id: c.id });

/**
 * Adds one more to tell: the team is searched on the server and the departments, being few, here;
 * the team comes first, then the departments that match.
 */
export default function NotifyLookupField({ workspaceSlug, departments, excludeIds, onPick, ariaLabel, placeholder, autoFocus }: Props) {
  const { t } = useTranslation();
  const departmentLabel = (name: string) => t("emailRules.notifyDepartment").replace("{name}", name);
  const label = (c: NotifyChoice) => c.kind === "user"
    ? `${c.person.firstName} ${c.person.lastName}`.trim() || c.person.email
    : departmentLabel(c.name);
  const search = async (q: string): Promise<NotifyChoice[]> => {
    const text = q.toLowerCase();
    const staff = await lookupStaff(workspaceSlug, q);
    return [
      ...staff.map((person): NotifyChoice => ({ kind: "user", person })),
      ...departments.filter((d) => !text || departmentLabel(d.name).toLowerCase().includes(text)).map((d): NotifyChoice => ({ kind: "department", id: d.id, name: d.name })),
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
      renderOption={(c) => c.kind === "user" ? (
        <span className="flex items-center gap-2.5">
          <UserAvatar avatarUrl={c.person.avatarUrl ?? null} userId={c.person.userId} firstName={c.person.firstName} lastName={c.person.lastName} team size="sm" />
          <span className="min-w-0">
            <span className="block text-sm text-body truncate">{label(c)}</span>
            <span className="block text-exs text-muted truncate">{c.person.email}</span>
          </span>
        </span>
      ) : <span className="block text-sm text-body truncate">{label(c)}</span>}
    />
  );
}
