import { useLocation, useParams } from "react-router";
import { domainWorkspaceSlug, isShortWorkspacePath } from "../domain/workspace-path";

/**
 * The workspace the page is about: the slug in its address, or, on the workspace's own domain,
 * that workspace when the page is one of its team pages at the root. Undefined outside a workspace.
 */
export default function useWorkspaceSlug(): string | undefined {
  const { workspaceSlug } = useParams();
  const { pathname } = useLocation();
  if (workspaceSlug) return workspaceSlug;
  return isShortWorkspacePath(pathname) ? domainWorkspaceSlug() ?? undefined : undefined;
}
