import { useParams } from "react-router";
import useConfig from "@modules/app/hooks/useConfig";
import { portalBasePath } from "@modules/workspace/domain/workspace-path";

export default function usePortalSlug(): string | undefined {
  const { workspaceSlug } = useParams();
  const { domainWorkspaces } = useConfig();
  return workspaceSlug || domainWorkspaces?.[0]?.slug;
}

/** Where the portal's pages start: "" on its own domain (the root), /portal/<slug> or /portal elsewhere. */
export function usePortalBasePath(): string {
  const { workspaceSlug } = useParams();
  return portalBasePath(workspaceSlug);
}
