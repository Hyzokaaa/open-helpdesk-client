import { codeLabel } from "./audit-summary";

/** The categories an audit entry can have, in the order the filters list them. */
export const AUDIT_CATEGORIES = ["ticket", "workspace", "user", "security", "email", "notifications", "config", "knowledge-base", "system", "billing"] as const;

type BadgeColor = "primary" | "yellow" | "green" | "red" | "gray" | "blue";

const CATEGORY_COLORS: Record<string, BadgeColor> = {
  ticket: "blue",
  workspace: "green",
  user: "primary",
  email: "yellow",
  notifications: "blue",
  config: "gray",
  "knowledge-base": "primary",
  system: "red",
  billing: "green",
  security: "red",
};

/** A category in the reader's language, or as stored when it has no translation. */
export function auditCategoryLabel(category: string | null | undefined, t: (key: string) => string): string {
  return codeLabel("auditLog.category", category, t);
}

/** The colour of a category's badge; grey for one it does not know. */
export function auditCategoryColor(category: string): BadgeColor {
  return CATEGORY_COLORS[category] ?? "gray";
}

/** The category filter's options, translated: the same in the workspace's audit log and the system logs. */
export function auditCategoryOptions(t: (key: string) => string): { value: string; label: string }[] {
  return AUDIT_CATEGORIES.map((category) => ({ value: category, label: auditCategoryLabel(category, t) }));
}
