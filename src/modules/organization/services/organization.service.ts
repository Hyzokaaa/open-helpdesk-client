import { http } from "@modules/app/modules/http/domain/http";

export interface Organization {
  id: string;
  name: string;
  description: string | null;
  notes: string | null;
  domains: string[];
  /** Short code, unique in the workspace (AVM); null when it has none. */
  reference: string | null;
  logo: string | null;
  /** A square image for small places; older servers do not send it. */
  icon?: string | null;
  memberCount?: number;
  /** Its tickets still being worked on, and all of them (discarded ones left out); older servers do not send it. */
  tickets?: { open: number; total: number };
  /** The workspace's references carry the organization and this one has no code for them. */
  needsReference?: boolean;
}

export async function listOrganizations(
  workspaceSlug: string,
  options?: { silent?: boolean },
): Promise<Organization[]> {
  const res = await http.get<Organization[]>(
    `/workspaces/${workspaceSlug}/organizations`,
    options?.silent ? { headers: { 'X-Silent-Errors': 'true' } } : undefined,
  );
  return res.data;
}

export async function getOrganization(
  workspaceSlug: string,
  organizationId: string,
): Promise<Organization> {
  const res = await http.get<Organization>(
    `/workspaces/${workspaceSlug}/organizations/${organizationId}`,
  );
  return res.data;
}

export async function createOrganization(
  workspaceSlug: string,
  data: { name: string; description?: string; notes?: string; domains?: string[]; reference?: string | null },
): Promise<Organization> {
  const res = await http.post<Organization>(
    `/workspaces/${workspaceSlug}/organizations`,
    data,
  );
  return res.data;
}

export async function updateOrganization(
  workspaceSlug: string,
  organizationId: string,
  data: { name?: string; description?: string | null; notes?: string | null; domains?: string[]; reference?: string | null },
): Promise<Organization> {
  const res = await http.patch<Organization>(
    `/workspaces/${workspaceSlug}/organizations/${organizationId}`,
    data,
  );
  return res.data;
}

export async function deleteOrganization(
  workspaceSlug: string,
  organizationId: string,
): Promise<void> {
  await http.delete(
    `/workspaces/${workspaceSlug}/organizations/${organizationId}`,
  );
}

/** The images an organization has: a logo, and a square icon for small places. */
export type OrganizationImage = "logo" | "icon";

export async function uploadOrganizationImage(
  workspaceSlug: string,
  organizationId: string,
  kind: OrganizationImage,
  file: File,
): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await http.post<Record<OrganizationImage, string>>(
    `/workspaces/${workspaceSlug}/organizations/${organizationId}/${kind}`,
    form,
  );
  return res.data[kind];
}

export interface OrganizationMember {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  /** Their role in the workspace: customers, and sometimes someone of the team (an in-house technician). */
  role: string;
}

export async function listOrganizationMembers(
  workspaceSlug: string,
  organizationId: string,
): Promise<OrganizationMember[]> {
  const res = await http.get<OrganizationMember[]>(
    `/workspaces/${workspaceSlug}/organizations/${organizationId}/members`,
  );
  return res.data;
}

export async function addOrganizationMember(
  workspaceSlug: string,
  organizationId: string,
  userId: string,
): Promise<void> {
  await http.post(
    `/workspaces/${workspaceSlug}/organizations/${organizationId}/members`,
    { userId },
  );
}

export async function removeOrganizationMember(
  workspaceSlug: string,
  organizationId: string,
  userId: string,
): Promise<void> {
  await http.delete(
    `/workspaces/${workspaceSlug}/organizations/${organizationId}/members/${userId}`,
  );
}

export async function deleteOrganizationImage(
  workspaceSlug: string,
  organizationId: string,
  kind: OrganizationImage,
): Promise<void> {
  await http.delete(`/workspaces/${workspaceSlug}/organizations/${organizationId}/${kind}`);
}
