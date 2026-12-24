/** Parts of the app an installation may leave out of some workspaces, as the server names them. */
export const WORKSPACE_FEATURES = [
  "custom-domain", "brand-colors", "email-templates", "sla", "surveys", "custom-fields", "api", "webhooks", "ai",
] as const;

export type WorkspaceFeature = (typeof WORKSPACE_FEATURES)[number];

/** Whether a workspace has a feature. Everything it is not told about, it has (older servers say nothing). */
export function hasFeature(unavailable: readonly string[] | null | undefined, feature: WorkspaceFeature): boolean {
  return !unavailable?.includes(feature);
}

/** The domain the workspace is served on; null while it has none, or its domain only leads to the installation. */
export function servedDomain(workspace: { customDomain: string | null; customDomainVerified: boolean; unavailableFeatures?: string[] }): string | null {
  return workspace.customDomainVerified && hasFeature(workspace.unavailableFeatures, "custom-domain") ? workspace.customDomain : null;
}
