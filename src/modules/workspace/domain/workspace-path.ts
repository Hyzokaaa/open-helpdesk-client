/**
 * Where a workspace's pages live. On its custom domain (one domain, one workspace) its pages sit at
 * the root, with no slug: the team's (/tickets/123, /settings/general), shared with customers who
 * sign in, the portal's home (/) and its knowledge base (/kb). A customer's private ticket link
 * stays /portal/tickets/<token> everywhere, so the links in emails never change. On the
 * installation's own address, where every workspace lives, the team's pages are under
 * /dashboard/workspaces/<slug> and the portal under /portal/<slug>.
 */

/** The team's pages of a workspace, by their first segment: the routes at the root of its domain. */
export const WORKSPACE_PAGES = [
  "tickets", "settings", "audit-log", "members", "contacts", "invitations", "tags", "departments", "teams",
  "organizations", "projects", "categories", "canned-responses", "email-rules", "custom-fields",
  "knowledge-base", "reports", "stats",
] as const;

const LONG_PREFIX = "/dashboard/workspaces/";

/** The workspace this custom domain serves, once the domain is known; null on the installation's address. */
let domainSlug: string | null = null;

/** Called once the custom domain is resolved: its workspace, or null. */
export function setDomainWorkspaceSlug(slug: string | null): void {
  domainSlug = slug;
}

export function domainWorkspaceSlug(): string | null {
  return domainSlug;
}

/** The workspace a custom domain serves: one domain has one workspace. */
export function onlyWorkspaceOf(workspaces: readonly { slug: string }[] | null | undefined): string | null {
  return workspaces?.length ? workspaces[0].slug : null;
}

const join = (base: string, page: string) => {
  const tail = page.replace(/^\/+/, "");
  return tail ? `${base}/${tail}` : base;
};

/** The path of one of the team's pages of a workspace; `page` like "tickets/123" or "settings/general?x=1". */
export function workspacePath(slug: string | null | undefined, page = ""): string {
  if (domainSlug && slug === domainSlug) return join("", page || "tickets");
  // A page that does not know its workspace yet links as it always did, without one
  return join(`${LONG_PREFIX}${slug ?? ""}`, page);
}

/** Where a workspace's customer portal starts: the root of its domain, else /portal/<slug> (/portal alone without one). */
export function portalBasePath(slug: string | null | undefined): string {
  if (domainSlug && (!slug || slug === domainSlug)) return "";
  return slug ? `/portal/${slug}` : "/portal";
}

/** A page of a workspace's customer portal; `page` like "kb" or "kb/article/x"; "" is its home. */
export function portalPath(slug: string | null | undefined, page = ""): string {
  return join(portalBasePath(slug), page) || "/";
}

/** A customer's own ticket, reached by its private link: the same address everywhere, as emails carry it. */
export function portalTicketPath(token: string): string {
  return `/portal/tickets/${token}`;
}

/**
 * The same page on the installation's own address, for one on the workspace's custom domain (path,
 * query and hash): the opposite of shortPathOnDomain, also where a page says where to go next.
 */
export function addressOnInstallation(page: { pathname: string; search: string; hash: string }, slug: string): string {
  const params = new URLSearchParams(page.search);
  const redirect = params.get("redirect");
  let search = page.search;
  if (redirect?.startsWith("/") && !redirect.startsWith("//")) {
    const [, path, query, hash] = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(redirect)!;
    params.set("redirect", pathOnInstallation(path, slug) + (query ?? "") + (hash ?? ""));
    search = `?${params}`;
  }
  return pathOnInstallation(page.pathname, slug) + search + page.hash;
}

function pathOnInstallation(pathname: string, slug: string): string {
  const [, first = "", ...rest] = pathname.split("/");
  if ((WORKSPACE_PAGES as readonly string[]).includes(first)) return `${LONG_PREFIX}${slug}${pathname}`;
  if (first === "") return `/portal/${slug}`;
  if (first === "kb") return `/portal/${slug}${pathname}`;
  // The portal's old addresses without the workspace; a customer's private link has none anywhere
  if (first === "portal" && (!rest[0] || rest[0] === "kb")) return join(`/portal/${slug}`, rest.join("/"));
  return pathname;
}

/** Whether this path is one of the team's pages at the root of the workspace's own domain. */
export function isShortWorkspacePath(pathname: string): boolean {
  if (!domainSlug) return false;
  const first = pathname.split("/")[1] ?? "";
  return (WORKSPACE_PAGES as readonly string[]).includes(first);
}

/** The workspace a path is about: the slug in a long one, the domain's in a short one; null otherwise. */
export function workspaceSlugOfPath(pathname: string): string | null {
  if (pathname.startsWith(LONG_PREFIX)) {
    const slug = pathname.slice(LONG_PREFIX.length).split("/")[0];
    return slug && slug !== "new" ? slug : null;
  }
  return isShortWorkspacePath(pathname) ? domainSlug : null;
}

/**
 * An old address on the workspace's own domain, as it is now: its team pages under
 * /dashboard/workspaces/<slug> go to the root, its portal under /portal goes to the root too,
 * except a customer's private ticket link (/portal/tickets/<token>), which stays. Null when the
 * path is not one of those. `slug` is the workspace the long path names, once any old slug it
 * used was resolved to the current one.
 */
export function shortPathOnDomain(pathname: string, slug: string | null = null): string | null {
  if (!domainSlug) return null;
  if (pathname.startsWith(LONG_PREFIX)) {
    const [named, ...rest] = pathname.slice(LONG_PREFIX.length).split("/");
    if ((slug ?? named) !== domainSlug) return null;
    return workspacePath(domainSlug, rest.join("/"));
  }
  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    const rest = pathname.slice("/portal".length).replace(/^\/+/, "");
    if (rest.startsWith("tickets/")) return null;
    // /portal/<slug>/… names the workspace (this one, or an old slug of it); /portal/kb… does not
    const [first, ...after] = rest.split("/");
    const named = first && first !== "kb" ? first : null;
    return portalPath(domainSlug, (named ? after : rest.split("/")).join("/"));
  }
  return null;
}
