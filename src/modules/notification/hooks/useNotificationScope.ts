import { useMemo } from "react";
import useConfig from "@modules/app/hooks/useConfig";
import { notificationScopeOf } from "../domain/notification-scope";

/**
 * The workspaces this address shows notifications of (null: all), and whether that is known yet:
 * on a custom domain the domain is resolved on load, and nothing is fetched before, so the bell
 * never shows another helpdesk's count for a moment.
 */
export default function useNotificationScope(): { workspaces: string[] | null; ready: boolean } {
  const { domainWorkspaces, loading } = useConfig();
  const key = domainWorkspaces ? domainWorkspaces.map((w) => w.slug).join(",") : null;
  const workspaces = useMemo(() => notificationScopeOf(domainWorkspaces), [key]);
  return { workspaces, ready: !loading };
}
