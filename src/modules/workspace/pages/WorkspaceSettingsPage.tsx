import { ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router";
import { toast } from "react-toastify";
import WorkspaceAuditRetentionSettings from "@modules/audit-log/components/WorkspaceAuditRetentionSettings";
import WorkspaceAiUsageSettings from "@modules/workspace/components/WorkspaceAiUsageSettings";
import TicketReferenceSettings from "../components/TicketReferenceSettings";
import TicketStatusSettings from "@modules/ticket-status/components/TicketStatusSettings";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useUser from "@modules/user/hooks/useUser";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import {
  WorkspaceDetail,
  getWorkspace,
  updateWorkspacePalette,
  ImportResult,
} from "../services/workspace.service";
import { PaletteContext } from "../context/PaletteProvider";
import PalettePicker from "../components/PalettePicker";
import EmailAddressesSettings from "../components/email-addresses/EmailAddressesSettings";
import EmailTemplatesSettings from "../components/email-templates/EmailTemplatesSettings";
import WorkspaceEmailLanguageSettings from "../components/WorkspaceEmailLanguageSettings";
import SlaSettings from "../components/SlaSettings";
import ApiKeySettings from "../components/ApiKeySettings";
import WebhookSettings from "../components/WebhookSettings";
import MatrixSettings from "../components/MatrixSettings";
import CustomDomainSettings from "../components/CustomDomainSettings";
import PortalAccessSettings, { PortalStateBadge } from "../components/PortalAccessSettings";
import useConfig from "@modules/app/hooks/useConfig";
import BrandingSettings from "../components/BrandingSettings";
import AvatarStylePicker from "@modules/user/components/AvatarStylePicker";
import TicketOpenModePicker from "@modules/ticket/components/TicketOpenModePicker";
import ClosedTicketSettings from "../components/ClosedTicketSettings";
import { TicketOpenModeContext } from "@modules/ticket/context/ticket-open-mode-context";
import { isTicketOpenMode, type TicketOpenMode } from "@modules/ticket/domain/ticket-open-mode";
import { AvatarStyleContext } from "@modules/user/context/avatar-style-context";
import { isAvatarStyle, type AvatarStyle } from "@modules/user/domain/avatar-style";
import { setWorkspaceAvatarStyle, setWorkspaceTicketOpenMode } from "../services/workspace.service";
import WorkspaceAnalyticsSettings from "../components/WorkspaceAnalyticsSettings";
import WorkspaceGeneralSettings from "../components/WorkspaceGeneralSettings";
import WorkspaceDataMigrationSettings from "../components/WorkspaceDataMigrationSettings";
import WorkspaceDeleteSettings from "../components/WorkspaceDeleteSettings";
import SettingsMenuLayout from "@modules/settings/components/SettingsMenuLayout";
import { MenuGroup, SectionHint } from "@modules/settings/components/SettingsMenuNav";
import { RelatedLink } from "@modules/settings/components/SettingsMenuSearch";
import useTranslation from "@modules/app/i18n/useTranslation";
import useMediaQuery from "@modules/app/hooks/useMediaQuery";
import { useLeaveGuard } from "@modules/app/hooks/useUnsavedChanges";
import { hasFeature, servedDomain } from "../domain/workspace-features";
import { KeptSettings, UnavailableFeatureMark, UnavailableFeatureNotice } from "../components/UnavailableFeature";
import { P } from "../domain/permissions";
import { SETTINGS_SECTIONS, SettingsGroupId, SettingsSectionId, movedSettingsSection, visibleSettingsSections } from "../domain/settings-sections";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
interface Props {
  /** Inside the admin panel: the workspace to show, and no URL of its own. */
  workspaceSlugProp?: string;
  onClose?: () => void;
}

export default function WorkspaceSettingsPage({ workspaceSlugProp, onClose }: Props = {}) {
  const params = useParams();
  const embedded = !!workspaceSlugProp;
  const routeSlug = useWorkspaceSlug();
  const workspaceSlug = workspaceSlugProp || routeSlug;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const confirmLeave = useLeaveGuard();
  const { user } = useUser();
  const { appUrl, avatarStyle: installationAvatarStyle, ticketOpenMode: installationTicketOpenMode } = useConfig();
  const { t } = useTranslation();
  const { can } = usePermissions(workspaceSlug);
  const { setPalette } = useContext(PaletteContext);
  const { setWorkspaceStyle } = useContext(AvatarStyleContext);
  const [savingAvatarStyle, setSavingAvatarStyle] = useState(false);
  const { setWorkspaceMode } = useContext(TicketOpenModeContext);
  const [savingTicketOpenMode, setSavingTicketOpenMode] = useState(false);
  // The admin panel is narrow: there the list and the section take turns, as on a phone
  const wide = useMediaQuery("(min-width: 768px)") && !embedded;

  const [workspace, setWorkspace] = useState<WorkspaceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  // Bumped after an import overwrote settings, so the sections holding their own copy remount
  const [importRound, setImportRound] = useState(0);
  const [embeddedSection, setEmbeddedSection] = useState<SettingsSectionId | undefined>();
  useEffect(() => {
    if (!workspaceSlug) return;
    getWorkspace(workspaceSlug)
      .then(setWorkspace)
      .finally(() => setLoading(false));
  }, [workspaceSlug]);

  const base = workspacePath(workspaceSlug, `settings`);
  // An old link (bookmark, email, another page) to a section that moved: its new address
  const moved = embedded ? null : movedSettingsSection(params.section);
  useEffect(() => {
    if (moved) navigate(`${base}/${moved.to}`, { replace: true });
  }, [moved?.to, base]);
  const requested = embedded ? embeddedSection : moved?.to ?? params.section;
  const access = {
    isSystemAdmin: user?.isSystemAdmin ?? false,
    isOwner: workspace?.isOwner ?? false,
    canManageSettings: can(P.WORKSPACE_SETTINGS_MANAGE),
    canManageAnalytics: can(P.WORKSPACE_ANALYTICS_MANAGE),
  };
  const sectionTitle = useCallback((id: SettingsSectionId) => t(SETTINGS_SECTIONS.find((s) => s.id === id)!.title), [t]);

  if (loading) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;
  if (!workspace) return null;

  const sections = visibleSettingsSections(access);
  // Older servers do not send these: the portal and the knowledge base were always open then
  const portalAccess = { portalEnabled: workspace.portalEnabled ?? true, publicKbEnabled: workspace.publicKbEnabled ?? true };
  const ownDomain = servedDomain(workspace);
  const portalUrl = ownDomain
    ? `https://${ownDomain}`
    : `${appUrl ?? window.location.origin}/portal/${workspace.slug}`;

  const handlePaletteChange = async (palette: string) => {
    try {
      await updateWorkspacePalette(workspace.slug, palette === "green" ? null : palette);
      setPalette(palette);
      const saved = palette === "green" ? null : palette;
      setWorkspace({ ...workspace, palette: saved, savedPalette: saved });
      toast.success(t("workspaceSettings.updated"));
    } catch (err: any) {
      if (!err?.handled) toast.error(t("workspaceSettings.updateError"));
    }
  };

  /** Where the workspace's tickets open: saved on the click, like the avatars. */
  const handleTicketOpenModeChange = async (mode: TicketOpenMode | null) => {
    if (!workspace) return;
    const previous = isTicketOpenMode(workspace.ticketOpenMode) ? workspace.ticketOpenMode : null;
    if (mode === previous) return;
    setWorkspace({ ...workspace, ticketOpenMode: mode });
    setWorkspaceMode(mode);
    setSavingTicketOpenMode(true);
    try {
      const saved = await setWorkspaceTicketOpenMode(workspace.slug, mode);
      const next = isTicketOpenMode(saved) ? saved : null;
      setWorkspace({ ...workspace, ticketOpenMode: next });
      setWorkspaceMode(next);
      toast.success(t("ticketOpenMode.saved"));
    } catch (err: any) {
      setWorkspace({ ...workspace, ticketOpenMode: previous });
      setWorkspaceMode(previous);
      if (!err?.handled) toast.error(t("ticketOpenMode.saveError"));
    } finally {
      setSavingTicketOpenMode(false);
    }
  };

  /** Saved on the click, like the palette; the whole app redraws without reloading. */
  const handleAvatarStyleChange = async (style: AvatarStyle | null) => {
    // Shown at once; put back if the server refuses it
    const previous = isAvatarStyle(workspace.avatarStyle) ? workspace.avatarStyle : null;
    setWorkspace({ ...workspace, avatarStyle: style });
    setWorkspaceStyle(style);
    setSavingAvatarStyle(true);
    try {
      const saved = await setWorkspaceAvatarStyle(workspace.slug, style);
      const next = isAvatarStyle(saved) ? saved : null;
      setWorkspace({ ...workspace, avatarStyle: next });
      setWorkspaceStyle(next);
      toast.success(t("avatarStyle.saved"));
    } catch (err: any) {
      setWorkspace({ ...workspace, avatarStyle: previous });
      setWorkspaceStyle(previous);
      if (!err?.handled) toast.error(t("avatarStyle.saveError"));
    } finally {
      setSavingAvatarStyle(false);
    }
  };

  const handleImported = async (result: ImportResult) => {
    if (!result.settingsApplied?.length) return;
    try {
      const updated = await getWorkspace(workspace.slug);
      setWorkspace(updated);
      if (result.settingsApplied.includes("palette")) setPalette(updated.palette ?? "green");
      setImportRound((round) => round + 1);
    } catch { /* the import succeeded; a reload shows the new settings */ }
  };

  /** Whether a section is about something this workspace does not have. */
  const missing = (id: SettingsSectionId) => {
    const feature = SETTINGS_SECTIONS.find((s) => s.id === id)?.feature;
    return feature && !hasFeature(workspace.unavailableFeatures, feature) ? feature : null;
  };

  const hint = (id: SettingsSectionId): SectionHint | null => {
    if (id === "portal") {
      return portalAccess.portalEnabled
        ? { label: t("portalAccess.portalOpen"), tone: "on" }
        : { label: t("portalAccess.portalClosed"), tone: "off" };
    }
    if (id === "custom-domain" && workspace.customDomain && !missing(id)) {
      return workspace.customDomainVerified
        ? { label: t("settingsNav.domainVerified"), tone: "on" }
        : { label: t("settingsNav.domainPending"), tone: "pending" };
    }
    return null;
  };

  const followLink = (e: React.MouseEvent, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    confirmLeave(() => navigate(path));
  };
  // A link inside a section to another one: the menu would not move the focus there, a plain jump will do
  const openSection = (id: SettingsSectionId) => confirmLeave(() => (embedded ? setEmbeddedSection(id) : navigate(`${base}/${id}`)));
  const membersPath = workspacePath(workspace.slug, `members`);
  const emailRulesPath = workspacePath(workspace.slug, `email-rules`);

  // Pages of their own in the sidebar that people look for among the settings: found by the search
  const related: RelatedLink[] = embedded ? [] : [
    ...(can(P.WORKSPACE_SETTINGS_MANAGE) ? [{ label: t("sidebar.emailRules"), path: emailRulesPath }] : []),
    ...(can(P.CUSTOM_FIELD_MANAGE) ? [{ label: t("sidebar.customFields"), path: workspacePath(workspace.slug, `custom-fields`) }] : []),
    ...(can(P.WORKSPACE_MEMBERS_VIEW) ? [{ label: t("sidebar.members"), path: membersPath }] : []),
  ];

  const sectionContent = (id: SettingsSectionId): ReactNode => {
    const slug = workspace.slug;
    const readOnly = !!missing(id);
    switch (id) {
      case "general":
        return (
          <div className="space-y-8">
          <WorkspaceGeneralSettings
            key={importRound}
            workspace={workspace}
            canEdit={can(P.WORKSPACE_SETTINGS_MANAGE)}
            onUpdated={setWorkspace}
            membersLink={!embedded && can(P.WORKSPACE_MEMBERS_VIEW)
              ? <Link to={membersPath} onClick={(e) => followLink(e, membersPath)} className="text-primary hover:underline">{t("settingsNav.manageMembers")} →</Link>
              : null}
          />
          {/* Its language: who manages the settings changes it */}
          {access.canManageSettings && (
            <div className="border-t border-border-card pt-6">
              <WorkspaceEmailLanguageSettings slug={slug} initial={workspace.defaultLanguage ?? null} initialChosen={workspace.defaultLanguageChosen ?? false} />
            </div>
          )}
          </div>
        );
      case "email":
        return (
          <div className="space-y-4">
            <EmailAddressesSettings
              slug={slug}
              initialSheet={searchParams.get("sheet") === "default-sender" ? "default-sender" : undefined}
              onInitialSheetClosed={() => setSearchParams((params) => { params.delete("sheet"); return params; }, { replace: true })}
            />
            {!embedded && (
              <p className="text-xs text-muted border-t border-border-card pt-3">
                {t("settingsNav.emailRulesHint")}{" "}
                <Link to={emailRulesPath} onClick={(e) => followLink(e, emailRulesPath)} className="text-primary hover:underline">{t("sidebar.emailRules")} →</Link>
              </p>
            )}
          </div>
        );
      case "email-templates":
        return <EmailTemplatesSettings slug={slug} readOnly={readOnly} />;
      case "ticket-view":
        return (
          <div data-setting="ticket-open-mode">
            <h3 className="text-sm font-body-semibold text-heading mb-1">{t("ticketOpenMode.title")}</h3>
            <p className="text-exs text-muted mb-3">{t("ticketOpenMode.workspaceHint")}</p>
            <TicketOpenModePicker
              value={isTicketOpenMode(workspace.ticketOpenMode) ? workspace.ticketOpenMode : null}
              inherited={{ mode: installationTicketOpenMode, label: t("ticketOpenMode.installation").replace("{mode}", t(`ticketOpenMode.${installationTicketOpenMode}`)) }}
              disabled={savingTicketOpenMode}
              onChange={handleTicketOpenModeChange}
            />
          </div>
        );
      case "ticket-references":
        return <TicketReferenceSettings slug={slug} workspaceName={workspace.name} />;
      case "ticket-statuses":
        return <TicketStatusSettings slug={slug} />;
      case "closed-tickets":
        return (
          <ClosedTicketSettings
            key={importRound}
            slug={slug}
            initialDays={workspace.reopenWindowDays ?? 14}
            onSaved={(days) => setWorkspace({ ...workspace, reopenWindowDays: days })}
          />
        );
      case "sla":
        return <SlaSettings key={importRound} slug={slug} readOnly={readOnly} />;
      case "portal":
        return (
          <PortalAccessSettings
            slug={slug}
            access={portalAccess}
            portalUrl={portalUrl}
            onChange={(next) => setWorkspace({ ...workspace, ...next })}
          />
        );
      case "branding":
        return (
          <div className="space-y-6">
            <div data-setting="palette">
              <h3 className="text-sm font-body-semibold text-heading mb-2">{t("workspaceSettings.palette")}</h3>
              {hasFeature(workspace.unavailableFeatures, "brand-colors") ? (
                <PalettePicker value={workspace.palette} onChange={handlePaletteChange} />
              ) : (
                <>
                  <UnavailableFeatureNotice feature="brand-colors" slug={slug} />
                  {workspace.savedPalette && (
                    <div className="mt-5">
                      <KeptSettings><PalettePicker value={workspace.savedPalette} onChange={() => {}} disabled /></KeptSettings>
                    </div>
                  )}
                </>
              )}
            </div>
            <div data-setting="avatars" className="border-t border-border-card pt-5">
              <h3 className="text-sm font-body-semibold text-heading mb-1">{t("avatarStyle.title")}</h3>
              <p className="text-exs text-muted mb-3">{t("avatarStyle.workspaceHint")}</p>
              <AvatarStylePicker
                value={isAvatarStyle(workspace.avatarStyle) ? workspace.avatarStyle : null}
                installationStyle={installationAvatarStyle}
                disabled={savingAvatarStyle}
                onChange={handleAvatarStyleChange}
              />
            </div>
            <div className="border-t border-border-card pt-5">
              <h3 className="text-sm font-body-semibold text-heading mb-2">{t("branding.title")}</h3>
              <BrandingSettings
                key={importRound}
                slug={slug}
                appName={workspace.appName}
                appSubtitle={workspace.appSubtitle}
                logo={workspace.logo}
                icon={workspace.icon}
                onUpdate={(appName, appSubtitle, logo, icon) => setWorkspace({ ...workspace, appName, appSubtitle, logo, icon })}
              />
            </div>
          </div>
        );
      case "custom-domain":
        return (
          <CustomDomainSettings
            slug={slug}
            unavailable={readOnly ? { redirectsUntil: workspace.customDomainRedirectsUntil ?? null } : undefined}
            currentDomain={workspace.customDomain}
            verified={workspace.customDomainVerified}
            verificationToken={workspace.domainVerificationToken}
            failingSince={workspace.customDomainFailingSince}
            trusted={workspace.customDomainTrusted}
            cnameTarget={workspace.cnameTarget}
            portalAccess={portalAccess}
            canSkipVerification={access.isSystemAdmin}
            onUpdate={(d, v, token) => setWorkspace({ ...workspace, customDomain: d, customDomainVerified: v, domainVerificationToken: token })}
            onCheckPassed={() => setWorkspace({ ...workspace, customDomainFailingSince: null, customDomainTrusted: true })}
          />
        );
      case "api-keys":
        return <ApiKeySettings slug={slug} readOnly={readOnly} />;
      case "webhooks":
        return <WebhookSettings slug={slug} readOnly={readOnly} />;
      case "matrix":
        return <MatrixSettings slug={slug} workspaceName={workspace.name} />;
      case "analytics":
        return <WorkspaceAnalyticsSettings key={importRound} slug={slug} />;
      case "ai-usage":
        return <WorkspaceAiUsageSettings slug={slug} />;
      case "audit-retention":
        return <WorkspaceAuditRetentionSettings slug={slug} />;
      case "data-migration":
        return <WorkspaceDataMigrationSettings slug={slug} onImported={handleImported} />;
      case "delete": {
        const canExport = sections.some((s) => s.id === "data-migration");
        return (
          <WorkspaceDeleteSettings
            slug={slug}
            workspaceName={workspace.name}
            exportHref={canExport && !embedded ? `${base}/data-migration` : undefined}
            onExport={canExport ? () => openSection("data-migration") : undefined}
            onDeleted={() => {
              if (onClose) onClose();
              // A full load, so the workspace leaves every list of the app
              else window.location.assign("/dashboard/settings/account");
            }}
          />
        );
      }
    }
  };

  // The page of something the workspace does not have says so first, then shows what is kept of it.
  // The email templates say it themselves: the footer, on the same page, is there for every workspace
  const renderSection = (id: SettingsSectionId): ReactNode => {
    const feature = missing(id);
    if (!feature || id === "email-templates") return sectionContent(id);
    return <><UnavailableFeatureNotice feature={feature} slug={workspace.slug} /><div className="mt-5 empty:hidden">{sectionContent(id)}</div></>;
  };

  const groups: MenuGroup[] = (["workspace", "channels", "tickets", "portal", "integrations", "data", "danger"] as SettingsGroupId[]).map((id) => ({
    id,
    // General stands on its own at the top: the app sidebar already says this is the workspace
    title: id === "workspace" || id === "danger" ? undefined : t(`settingsNav.group.${id}` as any),
    danger: id === "danger",
  }));

  return (
    <SettingsMenuLayout
      title={t("sidebar.settings")}
      subtitle={workspace.name}
      sections={sections}
      groups={groups}
      sectionTitle={sectionTitle}
      requested={requested}
      basePath={embedded ? undefined : base}
      onChooseInPlace={setEmbeddedSection}
      wide={wide}
      renderSection={renderSection}
      sectionBadge={(id) => id === "portal"
        ? <PortalStateBadge on={portalAccess.portalEnabled} onLabel={t("portalAccess.portalOpen")} offLabel={t("portalAccess.portalClosed")} />
        : null}
      hint={hint}
      mark={(id) => missing(id) && <UnavailableFeatureMark />}
      related={related}
      noAccess={<p className="text-sm text-muted text-center py-12">{t("workspaceSettings.noPermission")}</p>}
    />
  );
}
