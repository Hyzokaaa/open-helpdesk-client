import { createContext, useContext } from "react";
import useConfig from "@modules/app/hooks/useConfig";
import useUser from "@modules/user/hooks/useUser";
import { effectiveTicketOpenMode, type TicketOpenMode } from "../domain/ticket-open-mode";

interface TicketOpenModeContextValue {
  /** The open workspace's own choice; null keeps the installation's (or no workspace is open). */
  workspaceMode: TicketOpenMode | null;
  /** Takes a choice just saved in this tab, without reloading. */
  setWorkspaceMode: (mode: TicketOpenMode | null) => void;
  /** The workspace whose choice is known (loaded, or failed to load): until then a link that opens a ticket waits. */
  loadedFor: string | null;
}

/** Filled where the open workspace is loaded; outside it the installation's choice applies. */
export const TicketOpenModeContext = createContext<TicketOpenModeContextValue>({
  workspaceMode: null,
  setWorkspaceMode: () => {},
  loadedFor: null,
});

/** Where tickets open for the signed-in person, right here. */
export function useTicketOpenMode(): TicketOpenMode {
  const { workspaceMode } = useContext(TicketOpenModeContext);
  const { ticketOpenMode } = useConfig();
  const { user } = useUser();
  return effectiveTicketOpenMode(user?.ticketOpenMode, workspaceMode, ticketOpenMode);
}
