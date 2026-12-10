import LookupField from "@modules/app/modules/ui/components/LookupField/LookupField";
import useTranslation from "@modules/app/i18n/useTranslation";
import UserAvatar from "./UserAvatar";
import { UserLookupItem, lookupUsers } from "../services/user-lookup.service";

interface Props {
  value: UserLookupItem | null;
  onChange: (user: UserLookupItem | null) => void;
  /** People who cannot be picked here (already members, or chosen in another row). */
  excludeIds?: string[];
  placeholder?: string;
  /** The list pushes what follows down instead of floating over it: inside sheets, which clip what overflows. */
  inline?: boolean;
  /** Where to look: the installation's people by default; Add member asks for those not in the workspace yet. */
  search?: (q: string) => Promise<UserLookupItem[]>;
}

const label = (u: UserLookupItem) => `${u.firstName} ${u.lastName}`.trim() || u.email;

/** Picks one of the installation's people by typing part of their name or email. */
export default function UserLookupField({ value, onChange, excludeIds, placeholder, inline, search }: Props) {
  const { t } = useTranslation();
  return (
    <LookupField
      value={value}
      onChange={onChange}
      search={search ?? ((q) => lookupUsers(q, 10))}
      getId={(u) => u.id}
      getLabel={label}
      excludeIds={excludeIds}
      placeholder={placeholder ?? t("userLookup.placeholder")}
      inline={inline}
      renderOption={(u) => (
        <span className="flex items-center gap-2.5">
          <UserAvatar avatarUrl={u.avatarUrl} userId={u.id} firstName={u.firstName} lastName={u.lastName} size="sm" />
          <span className="min-w-0">
            <span className="block text-sm text-body truncate">{label(u)}{!u.isActive && <span className="text-muted"> · {t("admin.inactive")}</span>}</span>
            <span className="block text-exs text-muted truncate">{u.email}</span>
          </span>
        </span>
      )}
    />
  );
}
