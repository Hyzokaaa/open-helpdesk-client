import { isValidEmail } from "@modules/shared/domain/is-valid-email";

/**
 * Aliases with a wildcard, as the backend reads them (mailbox-address-match): one "*" before the "@"
 * for any text, the domain always written ("helpdesk-*@example.com", "*@example.com"). When two
 * mailboxes read the same inbox, an email goes to the one that matches it more closely: an exact
 * address before any wildcard, a longer wildcard before a shorter one; a tie, to both.
 */
export interface AliasOwner {
  address: string;
  addressMode?: string | null;
  acceptedAddresses?: string[] | null;
  imapHost?: string | null;
  imapUser?: string | null;
  imapFolder?: string | null;
}

const EXACT = Number.MAX_SAFE_INTEGER;

export function isWildcard(alias: string): boolean {
  return alias.includes("*");
}

/** An exact address, or a wildcard with one "*" before the "@" and a real domain after it. */
export function isValidAlias(alias: string): boolean {
  const value = alias.trim();
  if (!isWildcard(value)) return isValidEmail(value);
  const stars = value.split("*").length - 1;
  return stars === 1 && value.indexOf("*") < value.lastIndexOf("@") && isValidEmail(value.replace("*", "x"));
}

/** "*@example.com": everything the inbox gets for the domain. Its domain, else null. */
export function wholeDomainOf(alias: string): string | null {
  const value = alias.trim();
  return value.startsWith("*@") && isValidAlias(value) ? value.slice(2) : null;
}

export function aliasSpecificity(alias: string, address: string): number | null {
  const a = alias.trim().toLowerCase();
  const r = address.trim().toLowerCase();
  if (!isWildcard(a)) return a === r ? EXACT : null;
  const [before, after] = a.split("*");
  return r.length >= before.length + after.length && r.startsWith(before) && r.endsWith(after) ? before.length + after.length : null;
}

function ownAddresses(m: AliasOwner): string[] {
  return [m.address, ...(m.addressMode === "aliases" ? m.acceptedAddresses ?? [] : [])].filter((a) => a.trim());
}

export function mailboxSpecificity(m: AliasOwner, address: string): number | null {
  let best: number | null = null;
  for (const own of ownAddresses(m)) {
    const s = aliasSpecificity(own, address);
    if (s !== null && (best === null || s > best)) best = s;
  }
  return best;
}

const folderKey = (folder?: string | null) => {
  const name = folder?.trim() || "INBOX";
  return name.toUpperCase() === "INBOX" ? "INBOX" : name;
};

/** Whether two mailboxes read the same inbox: only then can they see, and compete for, the same email. */
export function sameInbox(a: Pick<AliasOwner, "imapHost" | "imapUser" | "imapFolder">, b: Pick<AliasOwner, "imapHost" | "imapUser" | "imapFolder">): boolean {
  const norm = (v?: string | null) => (v ?? "").trim().toLowerCase();
  return !!norm(a.imapHost) && norm(a.imapHost) === norm(b.imapHost) && norm(a.imapUser) === norm(b.imapUser) && folderKey(a.imapFolder) === folderKey(b.imapFolder);
}

/** An address both match, if any: the overlap of two aliases, worked out from their fixed parts. */
function commonAddress(a: string, b: string): string | null {
  const candidates: string[] = [];
  if (!isWildcard(a)) candidates.push(a);
  if (!isWildcard(b)) candidates.push(b);
  if (isWildcard(a) && isWildcard(b)) {
    const [pa, sa] = a.toLowerCase().split("*");
    const [pb, sb] = b.toLowerCase().split("*");
    const prefix = pa.length >= pb.length ? pa : pb;
    const suffix = sa.length >= sb.length ? sa : sb;
    candidates.push(`${prefix}…${suffix}`);
  }
  return candidates.find((c) => aliasSpecificity(a, c) !== null && aliasSpecificity(b, c) !== null) ?? null;
}

export type AliasOverlap = {
  /** The other mailbox, on the same inbox */
  mailbox: string;
  /** An address both take, to name in the notice ("…" stands for any text) */
  example: string;
  /** Who gets those emails: this mailbox, the other one, or both (a tie) */
  winner: "this" | "other" | "both";
  /** Why: an exact address wins over a wildcard, or the longer wildcard wins */
  reason: "exact" | "longer";
};

/**
 * What this mailbox shares with the others reading the same inbox: one notice per other mailbox and
 * outcome, with an example address. Only aliases with a wildcard can overlap in a new way, so a
 * mailbox without one says nothing.
 */
export function aliasOverlaps(mine: AliasOwner, others: (AliasOwner & { fromName?: string | null })[]): AliasOverlap[] {
  const own = ownAddresses(mine);
  const result: AliasOverlap[] = [];
  for (const other of others.filter((o) => sameInbox(mine, o))) {
    const theirs = ownAddresses(other);
    if (!own.some(isWildcard) && !theirs.some(isWildcard)) continue;
    for (const a of own) {
      for (const b of theirs) {
        if (!isWildcard(a) && !isWildcard(b)) continue;
        const example = commonAddress(a, b);
        if (!example) continue;
        const m = mailboxSpecificity(mine, example) ?? -1;
        const o = mailboxSpecificity(other, example) ?? -1;
        const winner = m > o ? "this" : o > m ? "other" : "both";
        const reason = Math.max(m, o) === EXACT ? "exact" : "longer";
        const name = other.fromName?.trim() || other.address;
        if (!result.some((r) => r.mailbox === name && r.winner === winner)) result.push({ mailbox: name, example, winner, reason });
      }
    }
  }
  return result;
}

/** The other mailbox on the same inbox that already has this very wildcard: saving it here is refused. */
export function wildcardTakenBy(alias: string, mine: AliasOwner, others: AliasOwner[]): string | null {
  if (!isWildcard(alias)) return null;
  const key = alias.trim().toLowerCase();
  const taken = others.find((o) => sameInbox(mine, o) && o.addressMode === "aliases" && (o.acceptedAddresses ?? []).some((a) => a.trim().toLowerCase() === key));
  return taken ? taken.address : null;
}
