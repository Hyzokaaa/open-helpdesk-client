import { http } from "@modules/app/modules/http/domain/http";

export interface Team {
  id: string;
  name: string;
  description: string;
  memberCount?: number;
  /** How many of its members are staff now: none, and it cannot take tickets. */
  agentCount?: number;
  /** Its agents with their photo and their role now (null when they left the workspace), from the list of teams. */
  members?: { userId: string; firstName: string; lastName: string; avatarUrl: string | null; role: string | null }[];
  /** Whether the viewer is one of its agents. */
  isMember?: boolean;
}

export interface TeamMember {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface TeamDetail {
  id: string;
  name: string;
  description: string;
  members: TeamMember[];
}

export async function listTeams(
  workspaceSlug: string,
  options?: { silent?: boolean },
): Promise<Team[]> {
  const res = await http.get<Team[]>(
    `/workspaces/${workspaceSlug}/teams`,
    options?.silent ? { headers: { 'X-Silent-Errors': 'true' } } : undefined,
  );
  return res.data;
}

export async function getTeam(
  workspaceSlug: string,
  teamId: string,
): Promise<TeamDetail> {
  const res = await http.get<TeamDetail>(
    `/workspaces/${workspaceSlug}/teams/${teamId}`,
  );
  return res.data;
}

export async function createTeam(
  workspaceSlug: string,
  data: { name: string; description?: string; memberUserIds?: string[] },
): Promise<Team> {
  const res = await http.post<Team>(
    `/workspaces/${workspaceSlug}/teams`,
    data,
  );
  return res.data;
}

export async function updateTeam(
  workspaceSlug: string,
  teamId: string,
  data: { name?: string; description?: string },
): Promise<Team> {
  const res = await http.patch<Team>(
    `/workspaces/${workspaceSlug}/teams/${teamId}`,
    data,
  );
  return res.data;
}

export async function deleteTeam(
  workspaceSlug: string,
  teamId: string,
): Promise<void> {
  await http.delete(
    `/workspaces/${workspaceSlug}/teams/${teamId}`,
  );
}

export async function addTeamMember(
  workspaceSlug: string,
  teamId: string,
  userId: string,
): Promise<void> {
  await http.post(
    `/workspaces/${workspaceSlug}/teams/${teamId}/members`,
    { userId },
  );
}

/** Replaces the team's agents with this list. */
export async function setTeamMembers(
  workspaceSlug: string,
  teamId: string,
  userIds: string[],
): Promise<{ added: string[]; removed: string[] }> {
  const res = await http.put<{ added: string[]; removed: string[] }>(
    `/workspaces/${workspaceSlug}/teams/${teamId}/members`,
    { userIds },
  );
  return res.data;
}

export async function removeTeamMember(
  workspaceSlug: string,
  teamId: string,
  userId: string,
): Promise<void> {
  await http.delete(
    `/workspaces/${workspaceSlug}/teams/${teamId}/members/${userId}`,
  );
}
