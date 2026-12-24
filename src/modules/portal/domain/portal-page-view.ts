/** What the portal's new-ticket page shows while and after it asks for the workspace's portal. */
export type PortalPageView = "loading" | "unavailable" | "not-found" | "ready";

/**
 * The page's state. With no workspace to ask about (/portal with no slug, outside a workspace's own
 * domain) nothing is asked, so it is not found at once instead of loading forever; the guard lets
 * the page in so that it says so (see portalEntry).
 */
export function portalPageView(state: {
  slug: string | undefined;
  loading: boolean;
  unavailable: boolean;
  notFound: boolean;
  hasInfo: boolean;
}): PortalPageView {
  if (!state.slug) return "not-found";
  if (state.loading) return "loading";
  if (state.unavailable) return "unavailable";
  if (state.notFound || !state.hasInfo) return "not-found";
  return "ready";
}
