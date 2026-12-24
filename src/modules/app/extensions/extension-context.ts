import { createContext, type ComponentType, type ReactNode } from "react";
import type { WorkspaceFeature } from "@modules/workspace/domain/workspace-features";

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

/** A workspace someone is about to create, or to restore after it was deleted. */
export interface WorkspaceOpening {
  kind: "create" | "restore";
  /** The deleted one; not there when creating. */
  workspaceId?: string;
  name: string;
  /** From the administration pages, where the workspace may be somebody else's. */
  asAdministrator?: boolean;
}

export interface WorkspaceOpeningDialogProps {
  opening: WorkspaceOpening;
  /** What the server asked to be agreed to, when it refused the last attempt for lack of it. */
  asked: unknown;
  /** It is being created or restored: confirming again does nothing. */
  busy: boolean;
  /** Goes on, with what the person agreed to (sent to the server as it is) or nothing. */
  onConfirm: (confirmation?: unknown) => void;
  onCancel: () => void;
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

  /**
   * Stands between "create" or "restore" and doing it (e.g. the cloud asks to agree to what it costs).
   * It decides whether there is something to ask: with nothing, it confirms without showing itself.
   */
  WorkspaceOpeningDialog?: ComponentType<WorkspaceOpeningDialogProps>;

  /**
   * Around the form that creates a workspace: shows it, or why this person cannot create one now.
   * Without children, only the reason, if there is one.
   */
  WorkspaceOpeningGate?: ComponentType<{ children?: ReactNode }>;

  /**
   * Inside the notice of a feature the workspace does not have (the server says which): why, and how to
   * get it. Without it the notice only says that it is not available.
   */
  UnavailableFeatureDetails?: ComponentType<{ feature: WorkspaceFeature; workspaceSlug: string }>;

  /** Translation key of the same in a few words, for the mark on menu entries. */
  unavailableFeatureLabel?: string;

  /** Under "Refusals with errorCode" in the API documentation: the codes the extension answers with. */
  ApiErrorCodes?: ComponentType<{ lang: "en" | "es" }>;

  /** In the API documentation of delegated sign-in, after how agents and customers are created. */
  ApiSignInNote?: ComponentType<{ lang: "en" | "es" }>;

  /** Translation key of a sentence added to the hint of the delegated sign-in permission of an API key. */
  apiSignInScopeHint?: string;
}

export const defaultExtensions: Extensions = {
  DashboardBanner: () => null,
  extraSettingsNav: [],
  extraAdminNav: [],
};

export const ExtensionContext = createContext<Extensions>(defaultExtensions);
