export const PRIORITIES = ["low", "medium", "high", "critical"] as const;
export const STATUSES = ["open", "pending", "in-progress", "waiting", "resolved", "discarded"] as const;
/** Statuses an open ticket can be picked up into; matches the backend's PickupTicket. */
export const PICKUP_STATUSES = ["pending", "in-progress", "resolved"] as const;
export const PRIORITY_COLORS: Record<string, "gray" | "blue" | "yellow" | "red"> = {
  low: "gray",
  medium: "blue",
  high: "yellow",
  critical: "red",
};

