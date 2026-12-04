import { useEffect, useState } from "react";

const EVENT = "workspace-suspended";

/** Suspended workspaces this tab has heard of, with the reason the administrator gave (null if none). */
const suspended = new Map<string, string | null>();

/**
 * A workspace turned out to be suspended (a 423 from the API, the live channel, or the workspaces
 * list): every view of it switches to the suspended screen instead of erroring piece by piece.
 */
export function notifyWorkspaceSuspended(workspaceSlug: string, reason: string | null) {
  // The live channel says only that it is: a reason already known is kept
  if (suspended.has(workspaceSlug) && (reason === null || suspended.get(workspaceSlug) === reason)) return;
  suspended.set(workspaceSlug, reason);
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: workspaceSlug }));
}

/** Reactivated: the list says it is live again, so its views open normally (without reloading the tab). */
export function notifyWorkspaceLive(workspaceSlug: string) {
  if (!suspended.delete(workspaceSlug)) return;
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: workspaceSlug }));
}

/** The slug in an API path of a workspace (`/workspaces/acme/tickets` → `acme`), if it is one. */
export function workspaceSlugOfPath(path: string | undefined): string | null {
  const match = /^\/?workspaces\/([^/?#]+)/.exec(path ?? "");
  if (!match || match[1] === "deleted" || match[1] === "check-slug") return null;
  return decodeURIComponent(match[1]);
}

/** Whether this workspace is suspended as far as this tab knows: `{ reason }` if so, null if not. */
export function useWorkspaceSuspension(workspaceSlug: string | undefined): { reason: string | null } | null {
  const read = () => (workspaceSlug && suspended.has(workspaceSlug) ? { reason: suspended.get(workspaceSlug) ?? null } : null);
  const [state, setState] = useState(read);

  useEffect(() => {
    setState(read());
    if (!workspaceSlug) return;
    const handler = (event: Event) => {
      if ((event as CustomEvent<string>).detail === workspaceSlug) setState(read());
    };
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceSlug]);

  return state;
}
