/**
 * How people without a photo are drawn: a plain grey figure, their initials, or a generated
 * openblobs avatar (the blobs; more designs can join as styles of their own). The installation picks one; a workspace keeps it or
 * picks its own. A photo always wins.
 */
export const AVATAR_STYLES = ["gray", "initials", "blobs"] as const;
export type AvatarStyle = (typeof AVATAR_STYLES)[number];

/** The generated styles, each an openblobs design of the same name. */
export type GeneratedAvatarStyle = Exclude<AvatarStyle, "gray" | "initials">;

/** What an installation that never chose shows: the blobs, as before the setting existed. */
export const DEFAULT_AVATAR_STYLE: AvatarStyle = "blobs";

export function isAvatarStyle(value: unknown): value is AvatarStyle {
  return typeof value === "string" && (AVATAR_STYLES as readonly string[]).includes(value);
}

export function isGeneratedStyle(style: AvatarStyle): style is GeneratedAvatarStyle {
  return style !== "gray" && style !== "initials";
}

/**
 * The style in force: the workspace's own when it chose one, else the installation's, else the
 * default. Anything unknown (a style from a newer server) counts as not chosen.
 */
export function effectiveAvatarStyle(workspace: unknown, installation: unknown): AvatarStyle {
  if (isAvatarStyle(workspace)) return workspace;
  if (isAvatarStyle(installation)) return installation;
  return DEFAULT_AVATAR_STYLE;
}
