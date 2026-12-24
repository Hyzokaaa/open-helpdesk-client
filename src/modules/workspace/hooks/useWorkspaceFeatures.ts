import { hasFeature, type WorkspaceFeature } from "../domain/workspace-features";
import usePermissions from "./usePermissions";

/** Which features the open workspace has; while `loading`, all of them are taken as there. */
export default function useWorkspaceFeatures(workspaceSlug: string | undefined) {
  const { unavailableFeatures, loading } = usePermissions(workspaceSlug);
  return { has: (feature: WorkspaceFeature) => hasFeature(unavailableFeatures, feature), loading };
}
