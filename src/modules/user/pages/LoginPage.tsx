import { LOCAL_STORAGE_KEY, LocalStorage } from "@modules/app/domain/core/local-storage";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import { login, getProfile, getAuthProviders, issueHandoffCode, type AuthProviders } from "../services/auth.service";
import {
  canReceiveHandoff,
  domainTakesSessions,
  goStoreOnInstallation,
  handoffAlreadyTried,
  installationOrigin,
  startReceive,
  startStoreAfterSignIn,
  takeHubOffer,
} from "../domain/session-handoff";
import { saveSession } from "@modules/app/domain/core/session";
import useUser from "../hooks/useUser";
import useTranslation from "@modules/app/i18n/useTranslation";
import useConfig from "@modules/app/hooks/useConfig";
import LanguageToggle from "@modules/app/components/LanguageToggle";
import BrandLogo from "@modules/app/components/BrandLogo";
import OAuthButtons from "../components/OAuthButtons";
import CookiePreferencesLink from "@modules/analytics/components/CookiePreferencesLink";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import { isClosedPortalSignIn, signInEntry } from "@modules/app/domain/core/entry";
import { pathAfterSignIn } from "@modules/onboarding/domain/after-sign-in";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setUser } = useUser();
  const { t } = useTranslation();
  const { saasMode, brandName, brandSubtitle, brandLogo, domainWorkspaces, sessionRememberDays, appUrl } = useConfig();
  const isCustomDomain = !!domainWorkspaces;

  // Sent here by a closed portal: speak to customers, not to the team
  const portalLinkNotice = searchParams.get("notice") === "portal-link";
  const forCustomers = isClosedPortalSignIn(searchParams, domainWorkspaces);

  // Decided once, on arrival: go on with a session, look for the installation's, or show the form
  const [entry] = useState(() => signInEntry({
    hasSession: !!LocalStorage.get(LOCAL_STORAGE_KEY.ACCESS_TOKEN),
    canHandoff: canReceiveHandoff(appUrl, domainTakesSessions(domainWorkspaces)),
    handoffTriedRecently: handoffAlreadyTried(),
    search: searchParams,
    closedPortal: forCustomers,
    currentUrl: window.location.pathname + window.location.search,
  }));

  const inviteEmail = searchParams.get("email") || "";

  const [email, setEmail] = useState(inviteEmail);
  const [password, setPassword] = useState("");
  // Offered as last chosen, so whoever always keeps it checked does not have to check it again
  const [rememberMe, setRememberMe] = useState(() => LocalStorage.get(LOCAL_STORAGE_KEY.LOGIN_REMEMBER_CHOICE) === "1");
  const [loading, setLoading] = useState(false);
  const [providers, setProviders] = useState<AuthProviders>({ google: false });

  useEffect(() => {
    if (entry.kind === "go") void pathAfterSignIn(entry.redirect).then((path) => navigate(path, { replace: true }));
    if (entry.kind === "handoff" && appUrl) void startReceive(appUrl, entry.redirect, entry.signIn);
    // Once, on arrival
  }, []);

  useEffect(() => {
    getAuthProviders().then(setProviders).catch(() => {});
  }, []);

  /**
   * Where to go once signed in. On a custom domain, a session kept signed in is first copied to
   * the installation's address, if it offered to keep one, so the next domain finds it.
   */
  const finishSignIn = async (remember: boolean) => {
    const path = await pathAfterSignIn(searchParams.get("redirect"));
    const copyToInstallation = remember && canReceiveHandoff(appUrl, domainTakesSessions(domainWorkspaces));
    const offer = copyToInstallation ? takeHubOffer() : null;
    if (copyToInstallation && !offer && appUrl) {
      // No offer in this tab (a sign-out skips the trip that brings one): go and fetch it now
      await startStoreAfterSignIn(appUrl, path);
      return;
    }
    if (offer && appUrl) {
      try {
        const code = await issueHandoffCode(installationOrigin(appUrl)!, offer.challenge);
        goStoreOnInstallation(appUrl, code, offer, path);
        return;
      } catch {
        // Not kept: the next domain asks for the password, as before
      }
    }
    navigate(path, { replace: true });
  };

  useEffect(() => {
    if (searchParams.get("error") === "oauth_failed") {
      toast.error(t("login.oauthFailed"));
    }
    if (searchParams.get("expired") === "1") {
      toast.info(t("login.sessionExpired"), { toastId: "session-expired" });
    }
  }, [searchParams, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await login({ email, password, rememberMe });
      LocalStorage.set(LOCAL_STORAGE_KEY.LOGIN_REMEMBER_CHOICE, rememberMe ? "1" : "0");
      saveSession(res, { remember: rememberMe });

      const profile = await getProfile();
      setUser(profile);

      await finishSignIn(rememberMe);
    } catch (err: unknown) {
      const error = err as { message?: string };
      toast.error(error.message || t("login.failed"));
    } finally {
      setLoading(false);
    }
  };

  // Leaving for the installation's address and back: nothing to show meanwhile
  if (entry.kind !== "form") return <div className="min-h-dvh bg-page" />;

  return (
    <div className="min-h-dvh flex flex-col bg-page">
      <div className="flex-1 flex items-center justify-center py-14">
        <div className="relative w-full max-w-sm">
          {/* The language above the card, as on the portal, without moving it: the card stays centred
              and a wide logo keeps its whole width */}
          <div className="absolute bottom-full right-0 mb-3">
            <LanguageToggle />
          </div>
          <div className="bg-surface rounded-card border-card p-8">
            {brandLogo && (
              <div className="flex justify-center mb-4">
                <BrandLogo src={brandLogo} size="xl" />
              </div>
            )}
            <h1 className="text-xl font-body-bold text-heading text-center">
              {brandSubtitle ? `${brandName} ${brandSubtitle}` : brandName}
            </h1>
            <p className="text-sm text-muted mb-6 text-center">
              {inviteEmail ? t("login.inviteHint").replace("{email}", inviteEmail) : t(forCustomers ? "login.customerSubtitle" : "login.subtitle")}
            </p>

            {portalLinkNotice && (
              <p role="status" className="text-sm text-body bg-surface-hover border border-border-card rounded-lg px-3 py-2 mb-4">
                {t("login.portalLinkNotice")}
              </p>
            )}

            <OAuthButtons providers={providers} rememberMe={rememberMe} onSuccess={async () => {
              const profile = await getProfile();
              setUser(profile);
              await finishSignIn(rememberMe);
            }} />

            <form onSubmit={handleSubmit}>
              <FormInput label={t("login.email")} required>
                <Input
                  type="email"
                  placeholder="email@example.com"
                  value={email}
                  onChange={setEmail}
                />
              </FormInput>

              <FormInput label={t("login.password")} required>
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={setPassword}
                />
              </FormInput>

              <Checkbox
                checked={rememberMe}
                onChange={setRememberMe}
                // How long it lasts, so nobody has to ask (feedback 2026-10-08)
                label={sessionRememberDays ? t("login.rememberMeFor").replace("{days}", String(sessionRememberDays)) : t("login.rememberMe")}
                className="mb-2"
              />

              <Button type="submit" full loading={loading} className="mt-2">
                {t("login.signIn")}
              </Button>
            </form>

            <div className="text-center mt-4 flex flex-col gap-2">
              <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                {t("login.forgotPassword")}
              </Link>
              {forCustomers ? (
                <p className="text-xs text-muted">{t("login.askInvitation")}</p>
              ) : saasMode && !isCustomDomain && (
                <Link to="/signup" className="text-xs text-primary hover:underline">
                  {t("login.noAccount")}
                </Link>
              )}
            </div>
          </div>

          {!isCustomDomain && (
            <div className="flex items-center justify-center gap-3 mt-4 text-[11px] text-muted">
              <a href="/terms" className="hover:text-heading transition-colors">{t("legal.terms")}</a>
              <span>·</span>
              <a href="/privacy" className="hover:text-heading transition-colors">{t("legal.privacy")}</a>
              <CookiePreferencesLink separator />
              {saasMode && (
                <>
                  <span>·</span>
                  <a href="/refund" className="hover:text-heading transition-colors">{t("legal.refund")}</a>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
