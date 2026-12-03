export type SlaTargetStatus =
  | { kind: "met" }
  | { kind: "missed" }
  /** Still on time; low when under a quarter of the target is left */
  | { kind: "remaining"; ms: number; low: boolean }
  /** The clock is stopped (the ticket waits on someone else), with this much left when it stopped */
  | { kind: "paused"; ms: number }
  | { kind: "overdue"; ms: number };

interface Input {
  /** Hours the policy gives for this priority; null when it sets none */
  targetHours: number | null;
  createdAt: string | null;
  /** When the first response or the resolution happened */
  completedAt: string | null;
  /** Set by the backend once it saw the deadline pass */
  breached: boolean;
  /** How long the clock was stopped before, in seconds: the deadline moves this much later */
  pausedSeconds?: number;
  /** Since when the clock is stopped; null while it runs */
  pausedAt?: string | null;
  now?: Date;
}

/**
 * Where a ticket stands against one SLA target. Null when there is no target to measure against.
 * A ticket closed without reaching the milestone (discarded, or resolved without a reply) is the
 * caller's to leave out, as the target no longer applies.
 */
export function slaTargetStatus({ targetHours, createdAt, completedAt, breached, pausedSeconds = 0, pausedAt = null, now = new Date() }: Input): SlaTargetStatus | null {
  if (targetHours === null || !createdAt) return null;
  const target = targetHours * 3600000;
  const deadline = new Date(createdAt).getTime() + target + pausedSeconds * 1000;

  if (completedAt) {
    return breached || new Date(completedAt).getTime() > deadline ? { kind: "missed" } : { kind: "met" };
  }
  // Stopped on time: what was left when it stopped; a breach from before the pause stays a breach
  if (pausedAt && !breached) {
    const leftAtPause = deadline - new Date(pausedAt).getTime();
    if (leftAtPause > 0) return { kind: "paused", ms: leftAtPause };
  }
  const left = deadline - now.getTime();
  if (left > 0) return { kind: "remaining", ms: left, low: left < target * 0.25 };
  return { kind: "overdue", ms: -left };
}
