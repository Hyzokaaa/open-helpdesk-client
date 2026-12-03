import type { SignupMethod, SignupSourceInfo } from "../domain/signup-origin";
import type { PreferenceValues } from "@modules/user/domain/preference-options";
import { http } from "@modules/app/modules/http/domain/http";

export interface UserItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isSystemAdmin: boolean;
  isActive: boolean;
  /** No email is sent to this person from any workspace, except password resets and account security. */
  emailsDisabled?: boolean;
  /** Signed link to the profile photo, or null for the generated avatar. */
  avatarUrl?: string | null;
  createdAt: string | null;
  signupMethod: SignupMethod | null;
  signupSource: SignupSourceInfo | null;
  planId?: string;
}

export async function listAllUsers(sort?: {
  sortBy?: string;
  sortOrder?: "ASC" | "DESC";
}): Promise<UserItem[]> {
  const res = await http.get<UserItem[]>("/users", { params: sort });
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
  isSystemAdmin: boolean;
  isEmailVerified: boolean;
  emailsDisabled: boolean;
  preferences: PreferenceValues;
  workspaces: { id: string; name: string; slug: string; role: string; suspended: boolean }[];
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
