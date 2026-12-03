/** The services an avatar can be imported from. */
export type AvatarImportSource = "matrix" | "gravatar";

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  isSystemAdmin: boolean;
  isEmailVerified: boolean;
  language: string;
  theme: string;
  dateFormat: string;
  timezone: string;
  /** Their own choice of where tickets open; null keeps each workspace's. Missing on older servers */
  ticketOpenMode?: string | null;
  avatarUrl: string | null;
  /** Which services they have an account linked in to import their avatar from (Gravatar needs none). */
  avatarImport: Record<AvatarImportSource, boolean>;
  /** What this user may do across the installation, as decided by the backend. */
  capabilities: {
    createWorkspace: boolean;
  };
}
