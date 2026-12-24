import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { notifyWorkspaceSuspended } from "@modules/workspace/domain/workspace-suspension";
import { ConfigContext, type DomainWorkspace } from "./config-context";
import { setInstallationLanguage, setSiteLanguage } from "../i18n/translations";
import { getPublicConfig, isInstallationAddress, resolveDomain } from "../services/config.service";
import { parseAnalyticsConfig, type AnalyticsConfig } from "@modules/analytics/domain/analytics-config";
import { API_URL, APP_NAME, APP_SUBTITLE } from "../domain/constants/env";
import { withPortalAccess } from "@modules/portal/domain/portal-access";
import { showFavicon } from "../utils/favicon";
import { measureIcon, showWebManifest } from "../utils/web-manifest";
import { brandIconUrl, brandWebManifest, iconTypeOf, type BrandIcon } from "../domain/web-manifest";
import { effectiveAvatarStyle, type AvatarStyle } from "@modules/user/domain/avatar-style";
import { effectiveTicketOpenMode, type TicketOpenMode } from "@modules/ticket/domain/ticket-open-mode";
import { addressOnInstallation, onlyWorkspaceOf, setDomainWorkspaceSlug } from "@modules/workspace/domain/workspace-path";

function applyNameSplit(fullName: string): { name: string; subtitle: string } {
  const endsWithHelpdesk = fullName.toLowerCase().endsWith("helpdesk");
  return {
    name: endsWithHelpdesk ? fullName.replace(/\s*[Hh]elpdesk$/, "") : fullName,
    subtitle: endsWithHelpdesk ? "Helpdesk" : "",
  };
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [saasMode, setSaasMode] = useState(false);
  const [paymentGateways, setPaymentGateways] = useState<string[]>([]);
  const [defaultGateway, setDefaultGateway] = useState("");
  const [paddleClientToken, setPaddleClientToken] = useState<string | null>(null);
  const [paddleEnvironment, setPaddleEnvironment] = useState("sandbox");
  const [aiEnabled, setAiEnabled] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [sessionRememberDays, setSessionRememberDays] = useState<number | null>(null);
  const [appUrl, setAppUrl] = useState<string | null>(null);
  const [systemEmailFrom, setSystemEmailFrom] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [domainWorkspaces, setDomainWorkspaces] = useState<DomainWorkspace[] | null>(null);
  const [upgradeNotificationsEnabled, setUpgradeNotificationsEnabled] = useState(true);
  const [analytics, setAnalytics] = useState<AnalyticsConfig | null>(null);
  const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>(effectiveAvatarStyle(null, null));
  const [ticketOpenMode, setTicketOpenMode] = useState<TicketOpenMode>(effectiveTicketOpenMode(null, null, null));
  const [systemBranding, setSystemBranding] = useState<{ appName: string | null; appSubtitle: string | null; logo: string | null; icon: string | null }>({ appName: null, appSubtitle: null, logo: null, icon: null });

  useEffect(() => {
    const init = async () => {
      const config = await getPublicConfig();
      // The main sign-in page speaks the installation's language, unless the visitor picked one
      setInstallationLanguage(config.defaultLanguage);
      setSaasMode(config.saasMode);
      setPaymentGateways(config.paymentGateways ?? []);
      setDefaultGateway(config.defaultGateway ?? "");
      setPaddleClientToken(config.paddleClientToken ?? null);
      setPaddleEnvironment(config.paddleEnvironment ?? "sandbox");
      setAiEnabled(config.aiEnabled ?? false);
      setEmailConfigured(config.emailConfigured ?? false);
      setSessionRememberDays(config.sessionRememberDays ?? null);
      setAppUrl(config.appUrl ?? null);
      setSystemEmailFrom(config.systemEmailFrom ?? null);
      setUpgradeNotificationsEnabled(config.upgradeNotificationsEnabled ?? true);
      setAnalytics(parseAnalyticsConfig(config.analytics));
      setAvatarStyle(effectiveAvatarStyle(null, config.avatarStyle));
      setTicketOpenMode(effectiveTicketOpenMode(null, null, config.ticketOpenMode));
      setSystemBranding({
        appName: config.brandingAppName ?? null,
        appSubtitle: config.brandingAppSubtitle ?? null,
        logo: config.brandingLogo ?? null,
        icon: config.brandingIcon ?? null,
      });

      // Only another address can be a workspace's custom domain: on the installation's own one
      // (FRONTEND_URL) the answer is always "none", so it is not asked
      if (!isInstallationAddress(config.appUrl)) {
        const answer = await resolveDomain(window.location.hostname);
        if (answer && "movedTo" in answer) {
          const { origin, slug } = answer.movedTo;
          if (origin !== window.location.origin) {
            // Its workspace is served on the installation's address now: to the same page there.
            // Replaced, never remembered by the browser: the domain may serve it again. The page
            // stays loading until it leaves
            window.location.replace(origin + addressOnInstallation(window.location, slug));
            await new Promise(() => {});
          }
        }
        const resolved = answer && "workspaces" in answer ? answer.workspaces : null;
        if (resolved) {
          // The domain's sign-in page and portal speak the language its workspace picked
          setSiteLanguage(resolved.find((ws) => ws.defaultLanguage)?.defaultLanguage);
          // Known as suspended from the start: its views show the suspended screen at once
          for (const ws of resolved) if (ws.suspended) notifyWorkspaceSuspended(ws.slug, null);
          // Its pages drop the slug from here on: the portal and the team's pages at the root
          setDomainWorkspaceSlug(onlyWorkspaceOf(resolved));
          setDomainWorkspaces(resolved);
        }
      }
    };
    init().finally(() => setLoading(false));
  }, []);

  const updateDomainWorkspaceAccess = useCallback((slug: string, access: { portalEnabled: boolean; publicKbEnabled: boolean }) => {
    setDomainWorkspaces((current) => withPortalAccess(current, slug, access));
  }, []);

  const { brandName, brandSubtitle, brandLogo, brandIcon, installationName } = useMemo(() => {
    // System branding (from DB) with env var fallback
    const sysName = systemBranding.appName ?? null;
    const sysSplit = sysName ? applyNameSplit(sysName) : null;
    const systemName = sysSplit?.name ?? APP_NAME;
    const systemSubtitle = systemBranding.appSubtitle ?? sysSplit?.subtitle ?? APP_SUBTITLE;
    const systemLogo = systemBranding.logo ?? null;
    const systemIcon = systemBranding.icon ?? null;
    const installationName = [systemName, systemSubtitle].filter(Boolean).join(" ");

    // Determine if workspace branding should apply
    // SaaS: only via custom domain. Selfhosted: always.
    const shouldApplyWorkspace = !saasMode || !!domainWorkspaces;
    const wsSource = shouldApplyWorkspace
      ? domainWorkspaces?.find((ws) => ws.appName || ws.appSubtitle || ws.logo || ws.icon) ?? null
      : null;

    if (!wsSource) {
      return { brandName: systemName, brandSubtitle: systemSubtitle, brandLogo: systemLogo, brandIcon: systemIcon, installationName };
    }

    // Workspace branding with field-by-field inheritance from system
    const wsAppName = wsSource.appName;
    const wsSplit = wsAppName ? applyNameSplit(wsAppName) : null;

    const name = wsSplit?.name ?? systemName;
    const subtitle = wsSource.appSubtitle ?? wsSplit?.subtitle ?? systemSubtitle;
    const logo = wsSource.logo ?? systemLogo;
    const icon = wsSource.icon ?? systemIcon;

    return { brandName: name, brandSubtitle: subtitle, brandLogo: logo, brandIcon: icon, installationName };
  }, [domainWorkspaces, systemBranding, saasMode]);

  useEffect(() => {
    document.title = brandSubtitle ? `${brandName} ${brandSubtitle}` : brandName;
  }, [brandName, brandSubtitle]);

  useEffect(() => {
    showFavicon(brandIcon ?? null);
  }, [brandIcon]);

  // The manifest an installed app takes its name and icon from: the brand's, when it has one
  useEffect(() => {
    if (loading) return;
    let current = true;
    const show = async () => {
      let icon: BrandIcon | null = null;
      if (brandIcon) {
        const type = iconTypeOf(brandIcon);
        const size = type === "image/svg+xml" ? { width: 0, height: 0 } : await measureIcon(brandIcon);
        if (size) icon = { url: brandIconUrl(API_URL, window.location.href, window.location.hostname), type, ...size };
      }
      if (!current) return;
      showWebManifest(brandWebManifest({
        title: [brandName, brandSubtitle].filter(Boolean).join(" "),
        shortTitle: brandName,
        icon,
        origin: window.location.origin,
        themeColor: document.querySelector<HTMLMetaElement>("meta[name='theme-color']")?.content ?? "#6366f1",
      }));
    };
    void show();
    return () => { current = false; };
  }, [loading, brandName, brandSubtitle, brandIcon]);

  return (
    <ConfigContext.Provider value={{ saasMode, paymentGateways, defaultGateway, paddleClientToken, paddleEnvironment, aiEnabled, emailConfigured, sessionRememberDays, appUrl, systemEmailFrom, upgradeNotificationsEnabled, analytics, loading, domainWorkspaces, updateDomainWorkspaceAccess, brandName, brandSubtitle, brandLogo, brandIcon, installationName, systemBranding, avatarStyle, setInstallationAvatarStyle: setAvatarStyle, setInstallationAiEnabled: setAiEnabled, ticketOpenMode, setInstallationTicketOpenMode: setTicketOpenMode }}>
      {children}
    </ConfigContext.Provider>
  );
}
