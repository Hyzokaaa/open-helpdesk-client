import LookupField from "@modules/app/modules/ui/components/LookupField/LookupField";
import useTranslation from "@modules/app/i18n/useTranslation";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "../domain/team-role";
import { StaffLookupItem, lookupPeople } from "../services/workspace.service";
import type { StaffChoice } from "./StaffLookupField";

interface Props {
  workspaceSlug: string;
  value: StaffChoice | null;
  onChange: (person: StaffLookupItem | null) => void;
  /** People who cannot be picked here (those already in the organization). */
  excludeIds?: string[];
  placeholder?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  /** The list opens in the flow, pushing what follows down (inside a sheet). */
  inline?: boolean;
}

const label = (p: StaffChoice) => `${p.firstName} ${p.lastName}`.trim() || p.email || p.userId;

/**
 * Picks anyone in the workspace, contacts first: on focus it lists the first ones, typing narrows it on
 * the server. The staff show their role, so nobody of the team is added by mistake.
 */
export default function PersonLookupField({ workspaceSlug, value, onChange, excludeIds, placeholder, ariaLabel, autoFocus, inline }: Props) {
  const { t, tEnum } = useTranslation();
  return (
    <LookupField<StaffChoice>
      value={value}
      // The options are whole lookup items; only the value shown may be a bare name
      onChange={(p) => onChange(p as StaffLookupItem | null)}
      search={(q) => lookupPeople(workspaceSlug, q)}
      getId={(p) => p.userId}
      getLabel={label}
      excludeIds={excludeIds}
      placeholder={placeholder ?? t("staffLookup.placeholder")}
      ariaLabel={ariaLabel}
      autoFocus={autoFocus}
      inline={inline}
      suggestOnFocus
      renderOption={(p) => (
        <span className="flex items-center gap-2.5">
          <UserAvatar avatarUrl={p.avatarUrl ?? null} userId={p.userId} firstName={p.firstName} lastName={p.lastName} team={isTeamRole(p.role ?? null)} size="sm" />
          <span className="min-w-0">
            <span className="block text-sm text-body truncate">{label(p)}</span>
            <span className="block text-exs text-muted truncate">{p.email}{p.role && isTeamRole(p.role) && <> · {tEnum("role", p.role)}</>}</span>
          </span>
        </span>
      )}
    />
  );
}
