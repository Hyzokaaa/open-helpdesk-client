import { searchText } from "@modules/app/domain/search-text";
import type { Workspace } from "../services/workspace.service";

/**
 * Whether one of your own workspaces answers a search: by name, address (slug) or custom domain,
 * ignoring case and accents and with look-alike letters treated as one ("VINTED" finds "VlNTED"), like
 * the server searches the others (which also looks at the owner, a field your own list does not
 * carry). An empty search matches every one.
 */
export function workspaceMatches(ws: Pick<Workspace, "name" | "slug" | "customDomain">, query: string): boolean {
  const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = fold(query.trim());
  if (!q) return true;
  // Folded too, as the server does: "rn" folds to "m", so "dealer" is only found as typed in "DealerNode"
  const folded = searchText(query);
  return [ws.name, ws.slug, ws.customDomain ?? ""].some((field) => fold(field).includes(q) || (!!folded && searchText(field).includes(folded)));
}
