import { useEffect, useState } from "react";
import { listTeams } from "../services/team.service";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";

/** One request per workspace while the page lives: every row of a list asks the same. */
const cache = new Map<string, Promise<string[]>>();

function myTeams(workspaceSlug: string): Promise<string[]> {
  let found = cache.get(workspaceSlug);
  if (!found) {
    found = listTeams(workspaceSlug, { silent: true })
      .then((teams) => teams.filter((team) => team.isMember).map((team) => team.id))
      .catch(() => { cache.delete(workspaceSlug); return []; });
    cache.set(workspaceSlug, found);
  }
  return found;
}

/** The ids of the teams the viewer is in, for the tickets assigned to them; empty until known. */
export default function useMyTeamIds(workspaceSlug: string | undefined, enabled = true): string[] {
  const [ids, setIds] = useState<string[]>([]);
  // Whoever may not see teams (a customer) has none to show, and asking would only be refused
  const { can, loading } = usePermissions(workspaceSlug);
  const mayAsk = !loading && can(P.TEAM_VIEW);
  useEffect(() => {
    if (!workspaceSlug || !enabled || !mayAsk) return;
    let alive = true;
    myTeams(workspaceSlug).then((found) => { if (alive) setIds(found); });
    return () => { alive = false; };
  }, [workspaceSlug, enabled, mayAsk]);
  return ids;
}
