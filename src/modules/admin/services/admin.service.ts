import type { SignupMethod, SignupSourceInfo } from "../domain/signup-origin";
import type { PreferenceValues } from "@modules/user/domain/preference-options";
import { http } from "@modules/app/modules/http/domain/http";
import type { Workspace } from "@modules/workspace/services/workspace.service";

export interface UserItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isSystemAdmin: boolean;
  isActive: boolean;
  /** Why a system administrator suspended them; null or missing when not suspended (or older servers) */
  suspendedReason?: string | null;
  /** No email is sent to this person from any workspace, except password resets and account security. */
  emailsDisabled?: boolean;
  /** Signed link to the profile photo, or null for the generated avatar. */
  avatarUrl?: string | null;
  createdAt: string | null;
  signupMethod: SignupMethod | null;
  signupSource: SignupSourceInfo | null;
  planId?: string;
}

/** Who the directory shows. */
export type UserDirectoryStatus = "all" | "active" | "inactive" | "admins";

export interface UserDirectoryParams {
  q?: string;
  status?: UserDirectoryStatus;
  sort?: string;
  order?: "asc" | "desc";
  page: number;
  limit: number;
}

/** A page of the installation's people, with how many active administrators there are in all. */
export interface UserDirectoryPage<T extends UserItem = UserItem> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  /** The last one cannot lose the role nor be deactivated. */
  activeAdmins: number;
}

export async function listUsersPage<T extends UserItem = UserItem>(params: UserDirectoryParams): Promise<UserDirectoryPage<T>> {
  const res = await http.get<UserDirectoryPage<T>>("/users", { params: { ...params, status: params.status === "all" ? undefined : params.status } });
  return res.data;
}

/** Which workspaces the directory shows; deleted ones are in Deleted items. */
export type WorkspaceDirectoryStatus = "all" | "active" | "suspended";

export interface WorkspaceDirectoryParams {
  q?: string;
  /** Only the workspaces the admin asking is not a member of */
  membership?: "others";
  status?: WorkspaceDirectoryStatus;
  sort?: string;
  order?: "asc" | "desc";
  page: number;
  limit: number;
}

export interface WorkspaceDirectoryPage {
  items: Workspace[];
  total: number;
  page: number;
  limit: number;
}

/** Every workspace of the installation, searched and paged (system administrators). */
export async function listWorkspaceDirectory(params: WorkspaceDirectoryParams): Promise<WorkspaceDirectoryPage> {
  const res = await http.get<WorkspaceDirectoryPage>("/admin/workspaces", { params: { ...params, status: params.status === "all" ? undefined : params.status } });
  return res.data;
}

export async function createUser(data: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  isSystemAdmin?: boolean;
  isEmailVerified?: boolean;
}): Promise<{ id: string; email: string }> {
  const res = await http.post("/users", data);
  return res.data;
}

export async function toggleSystemAdmin(
  userId: string,
  isSystemAdmin: boolean,
): Promise<void> {
  await http.patch(`/users/${userId}/system-admin`, { isSystemAdmin });
}

/** Suspends a person and the workspaces their account owns; only system administrators. */
export async function suspendUser(userId: string, reason: string): Promise<void> {
  await http.post(`/admin/users/${userId}/suspend`, { reason });
}

/** Lifts it, with the workspaces suspended because of them. */
export async function reactivateUser(userId: string): Promise<void> {
  await http.post(`/admin/users/${userId}/reactivate`);
}

/** Turns a workspace off for its members, customers and integrations, keeping everything. */
export async function suspendWorkspace(workspaceId: string, reason: string): Promise<void> {
  await http.post(`/admin/workspaces/${workspaceId}/suspend`, { reason });
}

export async function reactivateWorkspace(workspaceId: string): Promise<void> {
  await http.post(`/admin/workspaces/${workspaceId}/reactivate`);
}

export type MailWhileSuspended = "quiet" | "normal" | "discard";

/** When a workspace's last hour is worth an alert to the installation's admins; new workspaces get the lower limits. */
export interface AbuseAlertLimits {
  enabled: boolean;
  ticketsPerHour: number;
  customerEmailsPerHour: number;
  newWorkspaceTicketsPerHour: number;
  newWorkspaceCustomerEmailsPerHour: number;
}

export interface SafetySettings {
  mailWhileSuspended: MailWhileSuspended;
  abuseAlerts: AbuseAlertLimits;
  abuseAlertLimits: { min: number; max: number; newWorkspaceDays: number };
}

export type SafetySettingsPatch = { mailWhileSuspended?: MailWhileSuspended; abuseAlerts?: Partial<AbuseAlertLimits> };

export async function getSafetySettings(): Promise<SafetySettings> {
  return (await http.get<SafetySettings>("/admin/safety")).data;
}

export async function updateSafetySettings(patch: SafetySettingsPatch): Promise<SafetySettings> {
  return (await http.patch<SafetySettings>("/admin/safety", patch)).data;
}

export async function toggleUserActive(
  userId: string,
  isActive: boolean,
): Promise<void> {
  await http.patch(`/users/${userId}/active`, { isActive });
}

/** Stops or resumes every email to a person, except password resets and account security. */
export async function setUserEmailsDisabled(userId: string, disabled: boolean): Promise<{ emailsDisabled: boolean }> {
  const res = await http.patch(`/users/${userId}/emails`, { disabled });
  return res.data;
}

export async function updateUserProfile(
  userId: string,
  data: { firstName?: string; lastName?: string; email?: string },
): Promise<void> {
  await http.patch(`/users/${userId}/profile`, data);
}

/** A person as a system admin edits them: account, preferences and where they work. */
export interface AdminUserDetail {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string | null;
  signupMethod: SignupMethod | null;
  signupSource: SignupSourceInfo | null;
  isActive: boolean;
  suspendedReason?: string | null;
  isSystemAdmin: boolean;
  isEmailVerified: boolean;
  emailsDisabled: boolean;
  preferences: PreferenceValues;
  /** suspended: their membership; workspaceSuspended: the whole workspace (missing on older servers) */
  workspaces: { id: string; name: string; slug: string; role: string; suspended: boolean; workspaceSuspended?: boolean }[];
}

export async function getAdminUserDetail(userId: string): Promise<AdminUserDetail> {
  const res = await http.get<AdminUserDetail>(`/users/${userId}/detail`);
  return res.data;
}

export async function updateAdminUserPreferences(userId: string, preferences: Partial<PreferenceValues>): Promise<PreferenceValues> {
  const res = await http.patch<PreferenceValues>(`/users/${userId}/preferences`, preferences);
  return res.data;
}

/** Marks their address verified, for someone who cannot reach the link. */
/** Emails them the link to set a new password. */
export async function sendUserPasswordReset(userId: string): Promise<boolean> {
  const res = await http.post<{ sent: boolean }>(`/users/${userId}/password-reset`);
  return !!res.data?.sent;
}

/** Signs them out everywhere. */
export async function revokeUserSessions(userId: string): Promise<void> {
  await http.post(`/users/${userId}/sessions/revoke`);
}

export async function verifyUserEmail(userId: string): Promise<void> {
  await http.post(`/users/${userId}/verify-email`);
}
