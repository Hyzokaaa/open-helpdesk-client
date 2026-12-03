import { createContext, useContext } from "react";
import useConfig from "@modules/app/hooks/useConfig";
import { effectiveAvatarStyle, type AvatarStyle } from "../domain/avatar-style";

interface AvatarStyleContextValue {
  /** The open workspace's own avatar style; null keeps the installation's (or no workspace is open). */
  workspaceStyle: AvatarStyle | null;
  /** Takes a style just saved in this tab, without reloading. */
  setWorkspaceStyle: (style: AvatarStyle | null) => void;
}

/** Filled where the open workspace is loaded; outside it the installation's style applies. */
export const AvatarStyleContext = createContext<AvatarStyleContextValue>({
  workspaceStyle: null,
  setWorkspaceStyle: () => {},
});

/** How people without a photo are drawn right here. */
export function useAvatarStyle(): AvatarStyle {
  const { workspaceStyle } = useContext(AvatarStyleContext);
  const { avatarStyle } = useConfig();
  return effectiveAvatarStyle(workspaceStyle, avatarStyle);
}
