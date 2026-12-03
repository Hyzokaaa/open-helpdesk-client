import { ReactNode, useId } from "react";
import clsx from "clsx";
import Card from "@modules/app/modules/ui/components/Card/Card";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import useTranslation from "@modules/app/i18n/useTranslation";
import UserAvatar from "../UserAvatar";
import type { FieldStatus } from "./useFieldSave";

type BadgeColor = React.ComponentProps<typeof StatusBadge>["color"];

/** Who the page is about: avatar, name (or the email when there is none), email and what they are. */
export function PersonHeader({ userId, firstName, lastName, email, avatarUrl, team, badges, actions }: {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  team?: boolean;
  badges: { label: string; color: BadgeColor; title?: string }[];
  actions?: ReactNode;
}) {
  const name = `${firstName} ${lastName}`.trim();
  return (
    <div className="flex items-start gap-4">
      <UserAvatar avatarUrl={avatarUrl} userId={userId} firstName={firstName} lastName={lastName} team={team} size="lg" />
      <div className="min-w-0 flex-1">
        <h1 className="text-lg font-body-bold text-heading truncate">{name || email}</h1>
        {name && <p className="text-sm text-muted break-all">{email}</p>}
        {badges.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {badges.map((b) => <span key={b.label} title={b.title}><StatusBadge label={b.label} color={b.color} size="xs" /></span>)}
          </div>
        )}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}

/** Why something on the card cannot be changed here, in one sentence. */
export function LockNotice({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs text-muted bg-surface-hover rounded-md px-3 py-2 mb-3">
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 mt-px shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/** A group of settings, in a card with its title; red for the irreversible ones. */
export function SettingCard({ title, hint, lock, danger, children }: {
  title: string;
  hint?: string;
  lock?: ReactNode;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <h2 className={clsx("text-sm font-body-semibold", danger ? "text-red-700 dark:text-red-400" : "text-heading")}>{title}</h2>
      {hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}
      <div className="mt-3">
        {lock && <LockNotice>{lock}</LockNotice>}
        {children}
      </div>
    </Card>
  );
}

/** "Saved ✓" beside a label for a moment, or nothing; read out politely. */
export function SavedMark({ status }: { status: FieldStatus }) {
  const { t } = useTranslation();
  return (
    <span aria-live="polite" className="text-exs text-primary font-body-medium">
      {status === "saved" ? `${t("person.saved")} ✓` : ""}
    </span>
  );
}

/** A label and its hint on the left, its control on the right; the hint wraps under the label. */
export function SettingRow({ label, hint, status, children, labelId }: {
  label: string;
  hint?: ReactNode;
  status?: FieldStatus;
  children: ReactNode;
  labelId?: string;
}) {
  const fallback = useId();
  const id = labelId ?? fallback;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 py-3 first:pt-0 last:pb-0 border-b border-border-row last:border-b-0">
      <div className="min-w-0 flex-1">
        <p id={id} className="text-sm text-heading font-body-medium">
          {label} {status && <SavedMark status={status} />}
        </p>
        {hint && <div className="text-xs text-muted mt-0.5">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** A value shown as text where it cannot be changed: full contrast, not a greyed control. */
export function ReadOnlyField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 border-b border-border-row last:border-b-0">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-sm text-heading text-right min-w-0 break-words">{value}</span>
    </div>
  );
}
