import { useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import PageLoader from "@modules/shared/components/PageLoader/PageLoader";
import { listWorkspaces } from "@modules/workspace/services/workspace.service";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
import { resolveWorkspaceSlug } from "@modules/workspace/services/workspace.service";
/**
 * Where a closed portal leads once signed in: the workspace's tickets for whoever can see it, the
 * dashboard for anyone else (signed in for another workspace on the same domain, say).
 */
export default function PortalHomeRedirectPage() {
  const { workspaceSlug } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    if (!workspaceSlug) return;
    listWorkspaces()
      .then(async (workspaces) => {
        // Its current slug, when it was reached by an old one
        const current = workspaces.some((w) => w.slug === workspaceSlug) ? workspaceSlug : await resolveWorkspaceSlug(workspaceSlug);
        navigate(current && workspaces.some((w) => w.slug === current) ? workspacePath(current, "tickets") : "/dashboard", { replace: true });
      })
      .catch(() => navigate("/dashboard", { replace: true }));
  }, [workspaceSlug, navigate]);

  return <PageLoader />;
}
