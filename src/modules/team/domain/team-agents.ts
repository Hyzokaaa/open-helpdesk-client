/**
 * Whether a team can take tickets and be told things: somebody of the staff is in it. Members who
 * became contacts no longer count. Unknown (an older server) counts as yes: the server decides.
 */
export function teamHasAgents(team: { agentCount?: number }): boolean {
  return team.agentCount === undefined || team.agentCount > 0;
}
