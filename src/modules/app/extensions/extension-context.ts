import { createContext, type ComponentType, type ReactNode } from "react";

/** A sidebar link added by an extension. */
export interface ExtensionNavItem {
  label: string;
  path: string;
  /** Drawn at 18px in currentColor, like the core icons (see nav-icons.tsx). */
  icon?: ReactNode;
  /** Translation key of a group of its own in the menu; without one it joins the core pages. */
  group?: string;
  /** Whether this person sees it; asked once when the menu opens, and hidden until it answers. */
  isVisible?: () => Promise<boolean>;
  /**
   * Also listed in the person's menu at the top right, after the core account pages. Only read for
   * extraSettingsNav items (pages of "My account").
   */
  userMenu?: boolean;
  /**
   * The page holds tables or lists that use the whole width, as the core's own pages can say
   * (MenuSection.fullWidth); without it the page keeps a readable column. Only read for
   * extraSettingsNav items.
   */
  fullWidth?: boolean;
}

export interface Extensions {
  /** Component shown as a banner in the dashboard layout (e.g. trial/expiration warnings) */
  DashboardBanner: ComponentType;

  /** Additional nav items for the Settings section in sidebar; without an icon they get a generic one */
  extraSettingsNav: ExtensionNavItem[];

  /** Additional nav items for the Admin section in sidebar */
  extraAdminNav: ExtensionNavItem[];

  /** Extra routes rendered inside the dashboard protected area */
  extraDashboardRoutes?: ReactNode;

  /** Extra routes rendered at the top level (landing pages, etc.) */
  extraPublicRoutes?: ReactNode;

  /**
   * Render an onboarding step the core does not know (one an extension adds). Which steps there
   * are and in what order comes from the backend (GET /onboarding). Props: onDone (the step is
   * done: ask for the next one) and onSkip (leave it for later).
   */
  renderOnboardingStep?: (step: string, props: Record<string, unknown>) => ReactNode;

  /**
   * Shown at the top of the Updates page by a product built on the core (e.g. the cloud), which
   * then presents the core versions below as the base it runs on.
   */
  UpdatesHeader?: ComponentType;

  /**
   * One line for the Details column of the audit logs, for actions the extension records (e.g. the
   * cloud's billing); null leaves the entry to the core's own summary.
   */
  auditSummary?: (action: string, metadata: Record<string, unknown>, t: (key: string) => string) => string | null;

  /**
   * Extra fields at the end of the signup form, above the button (e.g. the cloud's announcements
   * consent). What they put in `value` is sent along with the signup.
   */
  SignupExtraFields?: ComponentType<{ value: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void }>;

  /** Shown at the end of Preferences (e.g. the cloud's announcements switch). */
  PreferencesExtra?: ComponentType;
}

export const defaultExtensions: Extensions = {
  DashboardBanner: () => null,
  extraSettingsNav: [],
  extraAdminNav: [],
};

export const ExtensionContext = createContext<Extensions>(defaultExtensions);
