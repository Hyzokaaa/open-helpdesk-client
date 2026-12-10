import { Navigate, useLocation } from "react-router";
import { shortPathOnDomain } from "@modules/workspace/domain/workspace-path";

/**
 * An old address on a workspace's own domain (/portal…, from emails, bookmarks and widgets) taken
 * to where that page is now. Replaced in the browser, never a lasting redirect: the domain could
 * change hands.
 */
export default function DomainAddressRedirect() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={(shortPathOnDomain(pathname) ?? "/") + search + hash} replace />;
}
