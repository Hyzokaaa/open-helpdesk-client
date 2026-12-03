import { DEFAULT_AVATAR_STYLE, isGeneratedStyle, type AvatarStyle, type GeneratedAvatarStyle } from "./avatar-style";

export type AvatarSource =
  | { kind: "photo"; url: string }
  | { kind: "blob"; seed: string; design: GeneratedAvatarStyle }
  | { kind: "initials"; initials: string }
  | { kind: "figure" };

interface AvatarPerson {
  avatarUrl?: string | null;
  userId?: string | null;
  firstName?: string;
  lastName?: string;
}

/**
 * What a user's avatar shows: their photo whatever the style; else what the style draws. A
 * generated avatar is seeded by the id, so it survives renames and is the same everywhere;
 * without an id there is no stable seed and the initials stay. Initials without a name, and
 * the grey style, are the plain figure.
 */
export function avatarSource({ avatarUrl, userId, firstName, lastName }: AvatarPerson, style: AvatarStyle = DEFAULT_AVATAR_STYLE): AvatarSource {
  if (avatarUrl) return { kind: "photo", url: avatarUrl };
  if (style === "gray") return { kind: "figure" };
  if (isGeneratedStyle(style) && userId) return { kind: "blob", seed: userId, design: style };
  const initials = ((firstName?.trim()[0] ?? "") + (lastName?.trim()[0] ?? "")).toUpperCase();
  return initials ? { kind: "initials", initials } : { kind: "figure" };
}
