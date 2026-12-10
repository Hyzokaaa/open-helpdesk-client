/** Who can be in a department: the team, not the requesters (the User role). Matches the backend. */
export const DEPARTMENT_ROLES = ["admin", "supervisor", "agent"];

export function canBeDepartmentAgent(role: string): boolean {
  return DEPARTMENT_ROLES.includes(role);
}

/** Whether two lists of agents hold different people, whatever the order. */
export function agentsChanged(before: string[], after: string[]): boolean {
  return before.length !== after.length || after.some((id) => !before.includes(id));
}
