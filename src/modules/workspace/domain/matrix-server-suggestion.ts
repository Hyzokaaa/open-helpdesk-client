/**
 * Where the server found for a Matrix ID came from: the clients' .well-known, the federation one's
 * host, the server name itself; "guess" is only the ID's server name.
 */
export type MatrixServerSource = "well-known" | "server-well-known" | "server-name" | "guess";

export interface MatrixServerSuggestion {
  serverName: string;
  homeserverUrl: string;
  source: MatrixServerSource;
}

/** "@bot:example.org" -> "example.org"; anything else -> "" */
export function matrixServerName(userId: string): string {
  const match = /^@[^:\s]+:([A-Za-z0-9.-]+\.[A-Za-z]{2,}(?::\d+)?)$/.exec(userId.trim());
  return match ? match[1].toLowerCase() : "";
}

/**
 * Whether a suggestion should fill the server address. Like the mail servers: it follows the
 * server name of the ID, except when the person typed the address themselves.
 */
export function shouldApplyMatrixServer(props: {
  suggestion: MatrixServerSuggestion;
  /** The server name whose address the field holds: the last one applied */
  appliedServerName: string;
  typed: boolean;
  current: string;
}): boolean {
  if (props.typed) return false;
  if (!props.current.trim()) return true;
  return props.suggestion.serverName !== props.appliedServerName;
}
