/**
 * What each workspace address the app was opened at turned out to be: the workspace's current
 * address, or null when the server does not tell (unknown, or not the caller's). Kept for the
 * session, and asked again in the background once it is a minute old, so a tab open while
 * somebody renames the workspace moves to the new address instead of failing.
 */
const known = new Map<string, { current: string | null; at: number }>();
const FRESH_MS = 60_000;

/** The current address for this one, undefined while nobody asked yet. */
export function currentSlugOf(slug: string): string | null | undefined {
  return known.get(slug)?.current;
}

/** Whether what is known of this address should be asked again (it may have moved since). */
export function isSlugStale(slug: string, now = Date.now()): boolean {
  const entry = known.get(slug);
  return !entry || now - entry.at > FRESH_MS;
}

export function rememberWorkspaceSlug(slug: string, current: string | null, now = Date.now()): void {
  known.set(slug, { current, at: now });
}

/** Whether a failed lookup of an address means there is no workspace there for the caller. */
export function isMissingWorkspace(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { status?: unknown }).status === 404;
}
