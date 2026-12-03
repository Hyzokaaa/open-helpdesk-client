/**
 * Which workspaces' notifications this address shows: on a workspace's custom domain only its own
 * (by the slugs the domain resolved to), on the central domain all of them (null).
 */
export function notificationScopeOf(domainWorkspaces: readonly { slug: string }[] | null | undefined): string[] | null {
  if (!domainWorkspaces) return null;
  return [...new Set(domainWorkspaces.map((w) => w.slug).filter(Boolean))];
}

/** The scope as the server reads it: nothing for all, a comma-separated list otherwise. */
export function scopeParams(workspaces: string[] | null | undefined): { workspaces?: string } {
  return workspaces ? { workspaces: workspaces.join(",") } : {};
}
