import { createContext, type ComponentType, type ReactNode } from "react";

/** A sidebar link added by an extension. */
export interface ExtensionNavItem {
  label: string;
  path: string;
  /** Drawn at 18px in currentColor, like the core icons (see nav-icons.tsx). */
  icon?: ReactNode;
  /** Translation key of a group of its own in the menu; without one it joins the core pages. */
  group?: string;
}

export interface Extensions {
  /** Component shown when a feature requires a higher plan */
  PlanGate: ComponentType<{ message: string }>;

  /** Component shown as a banner in the dashboard layout (e.g. trial/expiration warnings) */
  DashboardBanner: ComponentType;

  /** Check if an HTTP error is a plan-limit 403 */
  isPlanLimitError: (err: unknown) => boolean;

  /** Handle a plan-limit error (show toast, return true if handled) */
  handlePlanLimitError: (err: unknown, fallbackMessage?: string) => boolean;

  /** Get current user subscription (null = no billing system) */
  getSubscription: () => Promise<unknown | null>;

  /** Get available plans (empty = no billing system) */
  getPlans: () => Promise<unknown[]>;

  /** Additional nav items for the Settings section in sidebar; without an icon they get a generic one */
  extraSettingsNav: ExtensionNavItem[];

  /** Additional nav items for the Admin section in sidebar */
  extraAdminNav: ExtensionNavItem[];

  /** Extra routes rendered inside the dashboard protected area */
  extraDashboardRoutes?: ReactNode;

  /** Extra routes rendered at the top level (landing pages, etc.) */
  extraPublicRoutes?: ReactNode;

  /**
   * Render an onboarding step the core does not know (cloud's "plan"). Which steps there are
   * and in what order comes from the backend (GET /onboarding). Props: defaultPlan, onDone
   * (the step is done: ask for the next one) and onSkip (leave it for later).
   */
  renderOnboardingStep?: (step: string, props: Record<string, unknown>) => ReactNode;

  /** Get plan info for all users (admin only) */
  getUserPlans: () => Promise<Record<string, { planId: string; source: string }>>;

  /** Update a user's subscription (admin only) */
  adminUpdateSubscription: (userId: string, data: Record<string, unknown>) => Promise<void>;

  /** Get max agents per workspace for the current plan (null = unlimited or no billing) */
  getAgentLimit: () => Promise<number | null>;

  /** Check if a feature is locked by plan (returns false in core = always available) */
  isFeatureLocked: (feature: string) => Promise<boolean>;

  /**
   * Shown at the top of the Updates page by a product built on the core (e.g. the cloud), which
   * then presents the core versions below as the base it runs on.
   */
  UpdatesHeader?: ComponentType;

  /**
   * Extra fields at the end of the signup form, above the button (e.g. the cloud's announcements
   * consent). What they put in `value` is sent along with the signup.
   */
  SignupExtraFields?: ComponentType<{ value: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void }>;

  /** Shown at the end of Preferences (e.g. the cloud's announcements switch). */
  PreferencesExtra?: ComponentType;
}

const noopAsync = () => Promise.resolve(null);
const noopAsyncArray = () => Promise.resolve([]);
const noop = () => false;

const noopAsyncEmpty = () => Promise.resolve({} as Record<string, { planId: string; source: string }>);
const noopAsyncVoid = () => Promise.resolve();

export const defaultExtensions: Extensions = {
  PlanGate: () => null,
  DashboardBanner: () => null,
  isPlanLimitError: noop,
  handlePlanLimitError: noop,
  getSubscription: noopAsync,
  getPlans: noopAsyncArray,
  extraSettingsNav: [],
  extraAdminNav: [],
  getUserPlans: noopAsyncEmpty,
  adminUpdateSubscription: noopAsyncVoid as any,
  getAgentLimit: noopAsync as any,
  isFeatureLocked: () => Promise.resolve(false),
};

export const ExtensionContext = createContext<Extensions>(defaultExtensions);
