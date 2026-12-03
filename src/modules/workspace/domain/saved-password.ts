/** The server and account a password was saved for, or is about to be used with. */
export interface PasswordTarget {
  host?: string | null;
  user?: string | null;
  /** Saved encrypted, but the key changed since: it cannot be used any more */
  unreadable?: boolean;
}

const same = (a?: string | null, b?: string | null) => !!a?.trim() && !!b?.trim() && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Whether an empty password field still means the saved password: the backend only uses it with
 * the server and user it was saved for (`passwordForConnectionTest`), so once either changes the
 * password has to be typed again. So it has when it can no longer be read.
 */
export function savedPasswordApplies(saved: PasswordTarget | null | undefined, current: PasswordTarget): boolean {
  return !!saved && !saved.unreadable && same(saved.host, current.host) && same(saved.user, current.user);
}
