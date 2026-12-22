import { createContext } from "react";
import { APP_NAME, APP_SUBTITLE } from "../domain/constants/env";
import type { AnalyticsConfig } from "@modules/analytics/domain/analytics-config";
import { DEFAULT_AVATAR_STYLE, type AvatarStyle } from "@modules/user/domain/avatar-style";
import { DEFAULT_TICKET_OPEN_MODE, type TicketOpenMode } from "@modules/ticket/domain/ticket-open-mode";

export interface DomainWorkspace {
  slug: string;
  name: string;
  palette: string | null;
  appName: string | null;
  appSubtitle: string | null;
  logo: string | null;
  icon: string | null;
  /** What the domain shows someone signed out; missing on older servers (open) */
  portalEnabled?: boolean;
  publicKbEnabled?: boolean;
  /** Whether the installation hands sessions over to this domain (#37); missing on older servers (yes) */
  sessionHandoff?: boolean;
  /** The language its sign-in page and portal start in, when an admin picked one; missing on older servers */
  defaultLanguage?: string | null;
  /** Suspended by the installation's administrators: its pages say it is not available, without its branding */
  suspended?: boolean;
}

export interface ConfigContextProps {
  saasMode: boolean;
  paymentGateways: string[];
  defaultGateway: string;
  paddleClientToken: string | null;
  paddleEnvironment: string;
  aiEnabled: boolean;
  emailConfigured: boolean;
  sessionRememberDays: number | null;
  /** The installation's own address, through which custom domains pick up the session (#37). */
  appUrl: string | null;
  systemEmailFrom: string | null;
  upgradeNotificationsEnabled: boolean;
  /** Web analytics for this installation, or null when it is off. */
  analytics: AnalyticsConfig | null;
  loading: boolean;
  /** Custom domain mode: null = normal SaaS, array = filtered to these workspaces */
  domainWorkspaces: DomainWorkspace[] | null;
  /** Takes a workspace's new portal settings, saved in this tab, without reloading the page */
  updateDomainWorkspaceAccess: (slug: string, access: { portalEnabled: boolean; publicKbEnabled: boolean }) => void;
  brandName: string;
  /** The installation's own name (system branding), never a workspace's: who runs its analytics. */
  installationName: string;
  /** The installation's own branding as its administrators set it (null: not set), what a workspace's branding falls back to */
  systemBranding: { appName: string | null; appSubtitle: string | null; logo: string | null; icon: string | null };
  brandSubtitle: string;
  brandLogo: string | null;
  brandIcon: string | null;
  /** The installation's avatar style (workspaces may pick their own). */
  avatarStyle: AvatarStyle;
  /** Takes the installation's style just saved in this tab, without reloading */
  setInstallationAvatarStyle: (style: AvatarStyle) => void;
  /** After the AI provider is saved or turned off in Administration, without a reload. */
  setInstallationAiEnabled: (enabled: boolean) => void;
  /** Where tickets open in the installation (workspaces and people may choose otherwise). */
  ticketOpenMode: TicketOpenMode;
  /** Takes the installation's choice just saved in this tab, without reloading */
  setInstallationTicketOpenMode: (mode: TicketOpenMode) => void;
}

export const ConfigContext = createContext<ConfigContextProps>({
  saasMode: false,
  paymentGateways: [],
  defaultGateway: "",
  paddleClientToken: null,
  paddleEnvironment: "sandbox",
  aiEnabled: false,
  emailConfigured: false,
  sessionRememberDays: null,
  appUrl: null,
  systemEmailFrom: null,
  upgradeNotificationsEnabled: true,
  analytics: null,
  loading: true,
  domainWorkspaces: null,
  updateDomainWorkspaceAccess: () => {},
  brandName: APP_NAME,
  installationName: [APP_NAME, APP_SUBTITLE].filter(Boolean).join(" "),
  systemBranding: { appName: null, appSubtitle: null, logo: null, icon: null },
  brandSubtitle: APP_SUBTITLE,
  brandLogo: null,
  brandIcon: null,
  avatarStyle: DEFAULT_AVATAR_STYLE,
  setInstallationAvatarStyle: () => {},
  setInstallationAiEnabled: () => {},
  ticketOpenMode: DEFAULT_TICKET_OPEN_MODE,
  setInstallationTicketOpenMode: () => {},
});
