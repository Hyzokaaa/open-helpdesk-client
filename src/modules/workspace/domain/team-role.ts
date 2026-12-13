/** The workspace role of customers; every other role (admin, supervisor, agent) is the team. */
const CUSTOMER_ROLE = "user";

/** Whether a membership role belongs to the team. Unknown (no role) is not the team. */
export function isTeamRole(role: string | null | undefined): boolean {
  return !!role && role !== CUSTOMER_ROLE;
}

/** The colour of a role's badge, the same in every list of people. */
export function roleBadgeColor(role: string): "primary" | "blue" | "gray" {
  if (role === "admin") return "primary";
  if (role === "agent") return "blue";
  return "gray";
}
