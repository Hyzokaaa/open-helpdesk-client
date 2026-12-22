import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { ThemeProvider } from "@modules/app/context/ThemeProvider";
import { ConfigProvider } from "@modules/app/context/ConfigProvider";
import ExtensionProvider from "@modules/app/extensions/ExtensionProvider";
import useExtensions from "@modules/app/extensions/useExtensions";
import type { Extensions } from "@modules/app/extensions/extension-context";
import useTheme from "@modules/app/hooks/useTheme";
import useConfig from "@modules/app/hooks/useConfig";
import PageLoader from "@modules/shared/components/PageLoader/PageLoader";
import { UserProvider } from "@modules/user/context/UserProvider";
import DashboardLayout from "@modules/app/components/DashboardLayout";
import ProtectedRoute from "@modules/app/components/ProtectedRoute";
import AdminRoute from "@modules/app/components/AdminRoute";
import ProseStyles from "@modules/app/components/ProseStyles";
import WorkspaceGuard from "@modules/app/components/WorkspaceGuard";
import PortalGuard from "@modules/app/components/PortalGuard";
import RootRedirect from "@modules/app/components/RootRedirect";
import DomainAddressRedirect from "@modules/app/components/DomainAddressRedirect";
import { onlyWorkspaceOf } from "@modules/workspace/domain/workspace-path";
import CookieConsentBanner from "@modules/analytics/components/CookieConsentBanner";
import AnalyticsTracker from "@modules/analytics/components/AnalyticsTracker";
import NewBuildReload from "@modules/app/components/NewBuildReload";

// Route-level code splitting: every page is its own chunk, loaded on first visit.
// Layouts, guards and providers stay eager because every route needs them.
const LoginPage = lazy(() => import("@modules/user/pages/LoginPage"));
const SignupPage = lazy(() => import("@modules/user/pages/SignupPage"));
const AuthCallbackPage = lazy(() => import("@modules/user/pages/AuthCallbackPage"));
const VerifyEmailPage = lazy(() => import("@modules/user/pages/VerifyEmailPage"));
const ForgotPasswordPage = lazy(() => import("@modules/user/pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@modules/user/pages/ResetPasswordPage"));
const WorkspaceSettingsPage = lazy(() => import("@modules/workspace/pages/WorkspaceSettingsPage"));
const EmailTemplateEditorPage = lazy(() => import("@modules/workspace/pages/EmailTemplateEditorPage"));
const WorkspaceMembersPage = lazy(() => import("@modules/workspace/pages/WorkspaceMembersPage"));
const WorkspaceMemberPage = lazy(() => import("@modules/workspace/pages/WorkspaceMemberPage"));
const WorkspaceContactsPage = lazy(() => import("@modules/workspace/pages/WorkspaceContactsPage"));
const WorkspaceTagsPage = lazy(() => import("@modules/tag/pages/WorkspaceTagsPage"));
const WorkspaceDepartmentsPage = lazy(() => import("@modules/department/pages/WorkspaceDepartmentsPage"));
const WorkspaceTeamsPage = lazy(() => import("@modules/team/pages/WorkspaceTeamsPage"));
const WorkspaceTeamPage = lazy(() => import("@modules/team/pages/WorkspaceTeamPage"));
const TeamStatsPage = lazy(() => import("@modules/report/pages/TeamStatsPage"));
const WorkspaceOrganizationsPage = lazy(() => import("@modules/organization/pages/WorkspaceOrganizationsPage"));
const WorkspaceProjectsPage = lazy(() => import("@modules/project/pages/WorkspaceProjectsPage"));
const WorkspaceCategoriesPage = lazy(() => import("@modules/project/pages/WorkspaceCategoriesPage"));
const TicketsPage = lazy(() => import("@modules/ticket/pages/TicketsPage"));
const TicketCreatePage = lazy(() => import("@modules/ticket/pages/TicketCreatePage"));
const TicketDetailPage = lazy(() => import("@modules/ticket/pages/TicketDetailPage"));
const WorkspacesPage = lazy(() => import("@modules/workspace/pages/WorkspacesPage"));
const InvitationPage = lazy(() => import("@modules/workspace/pages/InvitationPage"));
const WorkspaceInvitationsPage = lazy(() => import("@modules/workspace/pages/WorkspaceInvitationsPage"));
const WorkspaceCreatePage = lazy(() => import("@modules/workspace/pages/WorkspaceCreatePage"));
const AdminUsersPage = lazy(() => import("@modules/admin/pages/AdminUsersPage"));
const AdminUserPage = lazy(() => import("@modules/admin/pages/AdminUserPage"));
const AdminWorkspacesPage = lazy(() => import("@modules/admin/pages/AdminWorkspacesPage"));
const AccountSection = lazy(() => import("@modules/user/components/AccountSection"));
const AccountLayout = lazy(() => import("@modules/user/components/AccountLayout"));
const PasswordSection = lazy(() => import("@modules/user/components/PasswordSection"));
const PreferencesSection = lazy(() => import("@modules/user/components/PreferencesSection"));
const NotificationsSection = lazy(() => import("@modules/user/components/NotificationsSection"));
const TicketPreferencesSection = lazy(() => import("@modules/user/components/TicketPreferencesSection"));
const DeletedWorkspacesPage = lazy(() => import("@modules/workspace/pages/DeletedWorkspacesPage"));
const NotificationsPage = lazy(() => import("@modules/notification/pages/NotificationsPage"));
const ChangelogPage = lazy(() => import("@modules/app/pages/ChangelogPage"));
const OnboardingPage = lazy(() => import("@modules/onboarding/pages/OnboardingPage"));
const WorkspaceAuditLogPage = lazy(() => import("@modules/audit-log/pages/WorkspaceAuditLogPage"));
const SystemLogsPage = lazy(() => import("@modules/audit-log/pages/SystemLogsPage"));
const WorkspaceCannedResponsesPage = lazy(() => import("@modules/canned-response/pages/WorkspaceCannedResponsesPage"));
const WorkspaceEmailRulesPage = lazy(() => import("@modules/email-rule/pages/WorkspaceEmailRulesPage"));
const WorkspaceCustomFieldsPage = lazy(() => import("@modules/custom-field/pages/WorkspaceCustomFieldsPage"));
const WorkspaceReportsPage = lazy(() => import("@modules/report/pages/WorkspaceReportsPage"));
const UserStatsPage = lazy(() => import("@modules/report/pages/UserStatsPage"));
const AdminSettingsPage = lazy(() => import("@modules/admin/pages/AdminSettingsPage"));
const AdminAnalyticsPage = lazy(() => import("@modules/admin/pages/AdminAnalyticsPage"));
const AdminAiUsagePage = lazy(() => import("@modules/admin/pages/AdminAiUsagePage"));
const AdminDeletedItemsPage = lazy(() => import("@modules/admin/pages/AdminDeletedItemsPage"));
const AdminUpdatesPage = lazy(() => import("@modules/admin/pages/AdminUpdatesPage"));
const PortalPage = lazy(() => import("@modules/portal/pages/PortalPage"));
const PortalTicketPage = lazy(() => import("@modules/portal/pages/PortalTicketPage"));
const PortalLinkRedirectPage = lazy(() => import("@modules/portal/pages/PortalLinkRedirectPage"));
const PortalHomeRedirectPage = lazy(() => import("@modules/portal/pages/PortalHomeRedirectPage"));
const PortalKbPage = lazy(() => import("@modules/portal/pages/PortalKbPage"));
const PortalKbCategoryPage = lazy(() => import("@modules/portal/pages/PortalKbCategoryPage"));
const PortalKbArticlePage = lazy(() => import("@modules/portal/pages/PortalKbArticlePage"));
const WorkspaceKbPage = lazy(() => import("@modules/knowledge-base/pages/WorkspaceKbPage"));
const PrivacyPage = lazy(() => import("@modules/legal/pages/PrivacyPage"));
const TermsPage = lazy(() => import("@modules/legal/pages/TermsPage"));
const ApiDocsPage = lazy(() => import("@modules/api-docs/pages/ApiDocsPage"));

function ThemedToast() {
  const { theme } = useTheme();
  const toastTheme = theme.startsWith("dark") ? "dark" : "light";
  return <ToastContainer position="top-right" autoClose={3000} theme={toastTheme} />;
}

function DomainGate({ children }: { children: React.ReactNode }) {
  const { loading } = useConfig();

  if (loading) {
    return <PageLoader />;
  }

  return <>{children}</>;
}

/**
 * The team's pages of a workspace, relative to where they hang: /dashboard/workspaces/:workspaceSlug
 * on the installation's address (with its own index), the root of the workspace's own domain
 * (where "/" is the portal's, or the sign-in's).
 */
function workspaceRoutes(withIndex = true) {
  return (
    <>
      {withIndex && <Route index element={<Navigate to="tickets" replace />} />}
      <Route path="settings/:section?" element={<WorkspaceSettingsPage />} />
      <Route path="settings/email-templates/:kind" element={<EmailTemplateEditorPage />} />
      <Route path="audit-log" element={<WorkspaceAuditLogPage />} />
      <Route path="members" element={<WorkspaceMembersPage />} />
      <Route path="members/:userId" element={<WorkspaceMemberPage />} />
      <Route path="contacts" element={<WorkspaceContactsPage />} />
      <Route path="invitations" element={<WorkspaceInvitationsPage />} />
      <Route path="tags" element={<WorkspaceTagsPage />} />
      <Route path="departments" element={<WorkspaceDepartmentsPage />} />
      <Route path="teams" element={<WorkspaceTeamsPage />} />
      <Route path="teams/:teamId" element={<WorkspaceTeamPage />} />
      <Route path="teams/:teamId/stats" element={<TeamStatsPage />} />
      <Route path="organizations" element={<WorkspaceOrganizationsPage />} />
      <Route path="projects" element={<WorkspaceProjectsPage />} />
      <Route path="categories" element={<WorkspaceCategoriesPage />} />
      <Route path="canned-responses" element={<WorkspaceCannedResponsesPage />} />
      <Route path="email-rules" element={<WorkspaceEmailRulesPage />} />
      <Route path="custom-fields" element={<WorkspaceCustomFieldsPage />} />
      <Route path="knowledge-base" element={<WorkspaceKbPage />} />
      <Route path="reports" element={<WorkspaceReportsPage />} />
      <Route path="stats" element={<UserStatsPage />} />
      <Route path="stats/:userId" element={<UserStatsPage />} />
      <Route path="tickets" element={<TicketsPage />} />
      <Route path="tickets/new" element={<TicketCreatePage />} />
      <Route path="tickets/:ticketId" element={<TicketDetailPage />} />
    </>
  );
}

function AppRoutes() {
  const { extraPublicRoutes, extraDashboardRoutes } = useExtensions();
  // On a workspace's own domain the portal and the team's pages share the root, with no slug
  const { domainWorkspaces } = useConfig();
  const onItsDomain = !!onlyWorkspaceOf(domainWorkspaces);

  return (
    <DomainGate>
    <Suspense fallback={<PageLoader />}>
    <Routes>
      {extraPublicRoutes}
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/docs" element={<ApiDocsPage />} />
      <Route path="/docs/:section" element={<ApiDocsPage />} />
      <Route path="/docs/reference/:operation" element={<ApiDocsPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      {onItsDomain ? (
        <>
          <Route element={<PortalGuard />}>
            <Route path="/kb" element={<PortalKbPage />} />
            <Route path="/kb/:categorySlug" element={<PortalKbCategoryPage />} />
            <Route path="/kb/article/:articleSlug" element={<PortalKbArticlePage />} />
          </Route>
          {/* A customer's private link stays the same everywhere: it is what emails carry */}
          <Route path="/portal/tickets/:portalToken" element={<PortalTicketPage />} />
          {/* The portal's old addresses (bookmarks, widgets): the team's long ones are WorkspaceGuard's */}
          <Route path="/portal/*" element={<DomainAddressRedirect />} />
        </>
      ) : (
        <>
          <Route element={<PortalGuard />}>
            <Route path="/portal" element={<PortalPage />} />
            <Route path="/portal/kb" element={<PortalKbPage />} />
            <Route path="/portal/kb/:categorySlug" element={<PortalKbCategoryPage />} />
            <Route path="/portal/kb/article/:articleSlug" element={<PortalKbArticlePage />} />
            <Route path="/portal/:workspaceSlug" element={<PortalPage />} />
            <Route path="/portal/:workspaceSlug/kb" element={<PortalKbPage />} />
            <Route path="/portal/:workspaceSlug/kb/:categorySlug" element={<PortalKbCategoryPage />} />
            <Route path="/portal/:workspaceSlug/kb/article/:articleSlug" element={<PortalKbArticlePage />} />
          </Route>
          <Route path="/portal/tickets/:portalToken" element={<PortalTicketPage />} />
        </>
      )}
      <Route path="/invite/:token" element={<InvitationPage />} />
      <Route element={<ProtectedRoute />}>
        {onItsDomain && (
          <Route element={<DashboardLayout />}>
            <Route element={<WorkspaceGuard />}>{workspaceRoutes(false)}</Route>
          </Route>
        )}
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={onItsDomain ? <Navigate to="/tickets" replace /> : <WorkspacesPage />} />
          <Route path="portal-link/:token" element={<PortalLinkRedirectPage />} />
          <Route path="portal/:workspaceSlug" element={<PortalHomeRedirectPage />} />
          <Route path="workspaces/new" element={<WorkspaceCreatePage />} />
          <Route element={<WorkspaceGuard />}>
            <Route path="workspaces/:workspaceSlug">{workspaceRoutes()}</Route>
          </Route>
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="settings" element={<Navigate to="account" replace />} />
          <Route element={<AccountLayout />}>
            <Route path="settings/account" element={<AccountSection />} />
            <Route path="settings/security" element={<PasswordSection />} />
            <Route path="settings/preferences" element={<PreferencesSection />} />
            <Route path="settings/tickets" element={<TicketPreferencesSection />} />
            <Route path="settings/notifications" element={<NotificationsSection />} />
            <Route path="deleted-workspaces" element={<DeletedWorkspacesPage />} />
          </Route>
          <Route path="changelog" element={<ChangelogPage />} />
          {extraDashboardRoutes}
          <Route element={<AdminRoute />}>
            <Route path="admin" element={<Navigate to="users" replace />} />
            <Route path="admin/users" element={<AdminUsersPage />} />
            <Route path="admin/users/:userId" element={<AdminUserPage />} />
            <Route path="admin/workspaces" element={<AdminWorkspacesPage />} />
            <Route path="admin/logs" element={<SystemLogsPage />} />
            {/* Branding became a section of the system settings; old links still land there */}
            <Route path="admin/branding" element={<Navigate to="/dashboard/admin/settings/branding" replace />} />
            <Route path="admin/analytics" element={<AdminAnalyticsPage />} />
            <Route path="admin/settings/:section?" element={<AdminSettingsPage />} />
            <Route path="admin/updates" element={<AdminUpdatesPage />} />
            <Route path="admin/deleted" element={<AdminDeletedItemsPage />} />
            <Route path="admin/ai-usage" element={<AdminAiUsagePage />} />
          </Route>
        </Route>
      </Route>
      <Route path="/" element={<RootRedirect />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
    </Suspense>
    </DomainGate>
  );
}

interface AppProps {
  extensions?: Partial<Extensions>;
}

export default function App({ extensions }: AppProps) {
  return (
    <ThemeProvider>
    <ConfigProvider>
    <ExtensionProvider extensions={extensions}>
    <BrowserRouter>
      <UserProvider>
        <ProseStyles />
        <ThemedToast />
        <AnalyticsTracker />
        <NewBuildReload />
        <CookieConsentBanner />
        <AppRoutes />
      </UserProvider>
    </BrowserRouter>
    </ExtensionProvider>
    </ConfigProvider>
    </ThemeProvider>
  );
}
