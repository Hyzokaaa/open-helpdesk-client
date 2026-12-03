import clsx from "clsx";
import { blobs, type Design } from "openblobs";
import { Openblob } from "openblobs/react";
import { avatarSource } from "../domain/avatar-source";
import type { AvatarStyle, GeneratedAvatarStyle } from "../domain/avatar-style";
import { useAvatarStyle } from "../context/avatar-style-context";

interface UserAvatarProps {
  avatarUrl?: string | null;
  /** Seeds the generated avatar shown when there is no photo. */
  userId?: string | null;
  firstName?: string;
  lastName?: string;
  /** Someone of the workspace team: their generated blob wears the headset. */
  team?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  /** Draws in this style instead of the one in force here (the settings' previews). */
  style?: AvatarStyle;
  className?: string;
}

const sizeClasses = {
  xs: "w-5 h-5 text-[9px]",
  sm: "w-6 h-6 text-[10px]",
  md: "w-8 h-8 text-xs",
  lg: "w-16 h-16 text-lg",
};

const iconSizes = { xs: 10, sm: 12, md: 16, lg: 28 };

// The same blob with a headset: everything else stays, so the person is still recognisable
const teamBlobs = blobs.with({ top: "headset" });

const DESIGNS: Record<GeneratedAvatarStyle, Design> = { blobs };

/** The openblobs design of a generated style; only the blobs mark the team. */
function designOf(style: GeneratedAvatarStyle, team: boolean | undefined): Design {
  return style === "blobs" && team ? teamBlobs : DESIGNS[style];
}

export default function UserAvatar({ avatarUrl, userId, firstName, lastName, team, size = "md", style, className }: UserAvatarProps) {
  const styleHere = useAvatarStyle();
  const name = `${firstName ?? ""} ${lastName ?? ""}`.trim();
  const source = avatarSource({ avatarUrl, userId, firstName, lastName }, style ?? styleHere);

  if (source.kind === "photo") {
    return (
      <img
        src={source.url}
        alt={name}
        className={clsx("rounded-full object-cover shrink-0", sizeClasses[size], className)}
      />
    );
  }

  if (source.kind === "blob") {
    return <Openblob seed={source.seed} design={designOf(source.design, team)} title={name || undefined} className={clsx("rounded-full shrink-0", sizeClasses[size], className)} />;
  }

  const iconSize = iconSizes[size];

  return (
    <div
      title={name || undefined}
      className={clsx(
        "rounded-full bg-surface-hover border border-border-card text-muted flex items-center justify-center shrink-0",
        sizeClasses[size],
        className,
      )}
    >
      {source.kind === "initials" ? (
        <span className="font-body-bold">{source.initials}</span>
      ) : (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      )}
    </div>
  );
}
