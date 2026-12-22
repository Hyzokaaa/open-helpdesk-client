import clsx from "clsx";
import { TeamGlyph } from "@modules/team/components/TeamIcon";

/** A team a ticket is assigned to, as a small badge with a group icon. */
export default function TeamBadge({ name, className }: { name: string; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full text-xs bg-surface-hover text-body border border-border-card", className)} title={name}>
      <TeamGlyph className="w-4 h-4 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  );
}
