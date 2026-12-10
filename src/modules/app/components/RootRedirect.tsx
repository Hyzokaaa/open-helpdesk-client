import { lazy } from "react";
import { Navigate } from "react-router";
import useConfig from "@modules/app/hooks/useConfig";
import { LOCAL_STORAGE_KEY, LocalStorage } from "@modules/app/domain/core/local-storage";
import { rootEntry } from "@modules/app/domain/core/entry";

const PortalPage = lazy(() => import("@modules/portal/pages/PortalPage"));

export default function RootRedirect() {
  const { domainWorkspaces } = useConfig();
  const entry = rootEntry(domainWorkspaces, !!LocalStorage.get(LOCAL_STORAGE_KEY.ACCESS_TOKEN));

  // On a custom domain with its portal open, the root is the portal itself
  if (entry.kind === "portal") return <PortalPage />;
  return <Navigate to={entry.to} replace />;
}
