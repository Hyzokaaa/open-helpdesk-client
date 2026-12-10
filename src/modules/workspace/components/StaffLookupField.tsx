import LookupField from "@modules/app/modules/ui/components/LookupField/LookupField";
import useTranslation from "@modules/app/i18n/useTranslation";
import UserAvatar from "@modules/user/components/UserAvatar";
import { StaffLookupItem, lookupStaff } from "../services/workspace.service";

/** Enough of a person to show who is chosen before the server is asked (e.g. the current assignee). */
export type StaffChoice = Pick<StaffLookupItem, "userId" | "firstName" | "lastName"> & Partial<StaffLookupItem>;

interface Props {
  workspaceSlug: string;
  value: StaffChoice | null;
  onChange: (person: StaffLookupItem | null) => void;
  /** People who cannot be picked here (yourself for a transfer, current followers). */
  excludeIds?: string[];
  placeholder?: string;
  ariaLabel?: string;
  inline?: boolean;
  autoFocus?: boolean;
}

const label = (p: StaffChoice) => `${p.firstName} ${p.lastName}`.trim() || p.email || p.userId;

/**
 * Picks one of the workspace's staff: on focus it lists the first ones by name, so a small team
 * reads like a dropdown, and typing narrows it on the server, so a large one works the same.
 */
export default function StaffLookupField({ workspaceSlug, value, onChange, excludeIds, placeholder, ariaLabel, inline, autoFocus }: Props) {
  const { t } = useTranslation();
  return (
    <LookupField<StaffChoice>
      value={value}
      onChange={(p) => onChange(p as StaffLookupItem | null)}
      search={(q) => lookupStaff(workspaceSlug, q)}
      getId={(p) => p.userId}
      getLabel={label}
      excludeIds={excludeIds}
      placeholder={placeholder ?? t("staffLookup.placeholder")}
      ariaLabel={ariaLabel}
      inline={inline}
      autoFocus={autoFocus}
      suggestOnFocus
      renderOption={(p) => (
        <span className="flex items-center gap-2.5">
          <UserAvatar avatarUrl={p.avatarUrl ?? null} userId={p.userId} firstName={p.firstName} lastName={p.lastName} team size="sm" />
          <span className="min-w-0">
            <span className="block text-sm text-body truncate">{label(p)}</span>
            <span className="block text-exs text-muted truncate">{p.email}</span>
          </span>
        </span>
      )}
    />
  );
}
