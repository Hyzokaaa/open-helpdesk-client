import type { Workspace } from "../services/workspace.service";

/**
 * Whether one of your own workspaces answers a search: by name, address (slug) or custom domain,
 * ignoring case, like the server searches the others (which also looks at the owner, a field your
 * own list does not carry). An empty search matches every one.
 */
export function workspaceMatches(ws: Pick<Workspace, "name" | "slug" | "customDomain">, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [ws.name, ws.slug, ws.customDomain ?? ""].some((field) => field.toLowerCase().includes(q));
}
