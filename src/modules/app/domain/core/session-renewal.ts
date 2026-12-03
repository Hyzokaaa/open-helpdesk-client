/** How renewing the session went. */
export type SessionRenewal = "renewed" | "rejected" | "unavailable";

/**
 * A renewal the server refused (the token expired, was revoked or is unknown) ends the session.
 * One it could not answer (no connection, a proxy's 502 while the server restarts or migrates,
 * too many requests) does not: the session is still good and is kept for when it answers.
 */
export function renewalFailure(status: number | undefined): Exclude<SessionRenewal, "renewed"> {
  return status === 400 || status === 401 || status === 403 ? "rejected" : "unavailable";
}

/**
 * Whether the profile failing to load when the app opens means the session is gone. Only a 401
 * does (the renewal behind it was refused too); anything else is the server not answering yet.
 */
export function profileErrorEndsSession(status: number | undefined): boolean {
  return status === 401;
}

/** How long to wait before trying the server again: 2 s, 4 s, 8 s… up to 30 s. */
export function reconnectDelay(attempt: number): number {
  return Math.min(30_000, 2_000 * 2 ** attempt);
}
