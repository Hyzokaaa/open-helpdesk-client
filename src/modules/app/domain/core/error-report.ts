import { isChunkLoadError } from "./stale-build";

/**
 * What the error screen says happened, in words a person can act on:
 * - offline: the browser has no connection; it comes back by itself.
 * - unreachable: the page could not reach the server (files or requests failed): a connection,
 *   VPN or a browser extension blocking it, or the server down for a moment.
 * - app: a fault in the app itself.
 */
export type ErrorKind = "offline" | "unreachable" | "app";

// How each browser says a request never got an answer (Chrome, Firefox, Safari)
const NETWORK_ERROR = /Failed to fetch|NetworkError|Load failed|Network Error|ERR_NETWORK|net::ERR_/i;

export function errorKindOf(error: unknown, online: boolean): ErrorKind {
  if (!online) return "offline";
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (isChunkLoadError(error) || NETWORK_ERROR.test(message)) return "unreachable";
  return "app";
}

/**
 * The technical details someone can copy and send to support: what failed, where and when, and
 * which version. The address goes without its query and fragment, which may carry codes or tokens.
 */
export function errorReport(error: unknown, at: { href: string; now: Date; version: string; userAgent: string }): string {
  const name = error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : String(error ?? "");
  let page = at.href;
  try {
    const url = new URL(at.href);
    page = url.origin + url.pathname;
  } catch {
    // Not a full address: keep it as it came
  }
  return [
    `${name}: ${message}`,
    `Page: ${page}`,
    `Time: ${at.now.toISOString()}`,
    `Version: ${at.version}`,
    `Browser: ${at.userAgent}`,
  ].join("\n");
}
