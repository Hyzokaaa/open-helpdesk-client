import { useState } from "react";
import { toast } from "react-toastify";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Button from "@modules/app/modules/ui/components/Button/Button";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import useTranslation from "@modules/app/i18n/useTranslation";
import { uiLanguageOf } from "@modules/app/i18n/translations";
import {
  setCustomDomain,
  verifyCustomDomain,
  recheckCustomDomain,
  DomainVerificationResult,
} from "../services/workspace.service";

interface Props {
  slug: string;
  currentDomain: string | null;
  verified: boolean;
  verificationToken: string | null;
  /** Since when the daily check finds the verified domain not pointing here (ISO), if it does. */
  failingSince?: string | null;
  /** False once it failed several days in a row: signing in there always asks for the password. */
  trusted?: boolean;
  /** Null when the installation did not set CUSTOM_DOMAIN_CNAME_TARGET: there is nothing to point to. */
  cnameTarget: string | null;
  /** System admins set domains already verified; everyone else proves control over DNS. */
  canSkipVerification: boolean;
  /** What the domain shows someone signed out, for the routes list */
  portalAccess?: { portalEnabled: boolean; publicKbEnabled: boolean };
  onUpdate: (domain: string | null, verified: boolean, token: string | null, cnameTarget?: string) => void;
  /** After Check now passes: the domain is no longer failing and receives sessions again. */
  onCheckPassed?: () => void;
  /** The workspace has no custom domain now: the one it had, until when it leads to the installation, and removing it. */
  unavailable?: { redirectsUntil: string | null };
}

export default function CustomDomainSettings({ slug, currentDomain, verified, verificationToken, failingSince, trusted = true, cnameTarget, canSkipVerification, portalAccess = { portalEnabled: true, publicKbEnabled: true }, onUpdate, onCheckPassed, unavailable }: Props) {
  const { t, lang } = useTranslation();
  const [domain, setDomain] = useState(currentDomain ?? "");
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [result, setResult] = useState<DomainVerificationResult | null>(null);
  const [activeCnameTarget, setActiveCnameTarget] = useState(cnameTarget);

  const hasChanges = domain.trim().toLowerCase() !== (currentDomain ?? "");
  const hasDomain = !!currentDomain;

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await setCustomDomain(slug, domain.trim() || null, canSkipVerification);
      if (res.cnameTarget) setActiveCnameTarget(res.cnameTarget);
      onUpdate(res.customDomain, res.customDomainVerified, res.domainVerificationToken);
      setResult(null);
      toast.success(res.customDomain ? t("customDomain.saved") : t("customDomain.removed"));
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || t("customDomain.saveError");
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await verifyCustomDomain(slug);
      setResult(res);
      if (res.verified) {
        onUpdate(currentDomain, true, verificationToken);
        toast.success(t("customDomain.verified"));
      }
    } catch {
      toast.error(t("customDomain.verifyError"));
    } finally {
      setVerifying(false);
    }
  };

  // A failure counts nothing on the server, so it can be pressed again while the DNS propagates
  const handleRecheck = async () => {
    setRechecking(true);
    try {
      const res = await recheckCustomDomain(slug);
      if (res.dnsValid || res.txtValid) {
        onCheckPassed?.();
        toast.success(t("customDomain.checkPassed"));
      } else {
        toast.warning(t("customDomain.checkStillFailing"));
      }
    } catch {
      toast.error(t("customDomain.checkError"));
    } finally {
      setRechecking(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    try {
      await setCustomDomain(slug, null);
      setDomain("");
      setResult(null);
      onUpdate(null, false, null);
      toast.success(t("customDomain.removed"));
    } catch {
      toast.error(t("customDomain.saveError"));
    } finally {
      setSaving(false);
    }
  };

  if (unavailable) {
    if (!currentDomain) return null;
    return (
      <div data-setting="custom-domain-address" className="space-y-3">
        <p className="text-xs text-muted">{t("feature.keptToRemove")}</p>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border-card bg-surface">
          <div className="min-w-0">
            <p className="text-sm font-body-medium text-heading break-all">{currentDomain}</p>
            {verified && (
              <p className="text-xs text-muted">
                {unavailable.redirectsUntil
                  ? t("customDomain.redirectsUntil").replace("{date}", new Date(unavailable.redirectsUntil).toLocaleDateString(uiLanguageOf(lang).locale, { year: "numeric", month: "long", day: "numeric" }))
                  : t("customDomain.redirectsEnded")}
              </p>
            )}
          </div>
          <Button size="xs" color="danger" onClick={handleRemove} loading={saving}>{t("customDomain.remove")}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        {canSkipVerification ? t("customDomain.descDirect") : t("customDomain.descWithDns")}
      </p>

      <div data-setting="custom-domain-address" className="flex items-end gap-2">
        <FormInput label={t("customDomain.label")} className="flex-1 !mb-0">
          <Input
            value={domain}
            onChange={setDomain}
            size="sm"
            placeholder="helpdesk.yourcompany.com"
          />
        </FormInput>
        <Button size="xs" color="primary" onClick={handleSave} loading={saving} disabled={!hasChanges && hasDomain}>
          {hasDomain && !hasChanges ? t("customDomain.saved") : t("settings.save")}
        </Button>
      </div>

      {hasDomain && (
        <div className="space-y-3">
          <div data-setting="custom-domain-verify" className="flex items-center gap-2">
            <StatusBadge
              label={verified ? t("customDomain.verified") : t("customDomain.pending")}
              color={verified ? "green" : "yellow"}
              size="xs"
            />
            {!verified && activeCnameTarget && (
              <Button size="xs" color="light" onClick={handleVerify} loading={verifying}>
                {t("customDomain.verify")}
              </Button>
            )}
            <Button size="xs" color="danger" onClick={handleRemove} loading={saving}>
              {t("customDomain.remove")}
            </Button>
          </div>

          {/* The daily check no longer finds the verified domain pointing here */}
          {verified && failingSince && (
            <div data-setting="custom-domain-check" className="bg-surface-hover rounded-lg p-3 space-y-1">
              <p className="text-xs font-body-medium text-heading">
                {t(trusted ? "customDomain.checkFailing" : "customDomain.checkDistrusted")
                  .replace("{date}", new Date(failingSince).toLocaleDateString(uiLanguageOf(lang).locale))}
              </p>
              <p className="text-exs text-muted">
                {activeCnameTarget
                  ? t(verificationToken ? "customDomain.checkFixWithRecord" : "customDomain.checkFix")
                    .replace("{target}", activeCnameTarget)
                    .replace("{domain}", currentDomain ?? "")
                  : t("customDomain.checkNoTarget")}
              </p>
              {activeCnameTarget && (
                <div className="pt-1">
                  <Button size="xs" color="light" onClick={handleRecheck} loading={rechecking}>
                    {t("customDomain.checkNow")}
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Without a target the DNS instructions cannot work: say who has to set it */}
          {!verified && !activeCnameTarget && (
            <div className="bg-surface-hover rounded-lg p-3">
              <p className="text-xs text-body">{t("customDomain.noTarget")}</p>
            </div>
          )}

          {/* DNS verification instructions, for domains not verified yet */}
          {!verified && verificationToken && activeCnameTarget && (
            <div data-setting="custom-domain-dns-records" className="bg-surface-hover rounded-lg p-3 space-y-2">
              <p className="text-xs font-body-medium text-heading">{t("customDomain.dnsInstructions")}</p>
              <div className="space-y-1.5">
                <div className="text-xs">
                  <span className="text-subtle">1. {t("customDomain.dnsRecord")}</span>
                  <div className="font-mono text-xs bg-surface p-1.5 rounded mt-0.5 text-body">
                    CNAME {currentDomain} → {result?.cnameTarget ?? activeCnameTarget}
                    {result && (
                      <StatusBadge label={result.dnsValid ? "OK" : "Missing"} color={result.dnsValid ? "green" : "red"} size="xs" />
                    )}
                  </div>
                  <p className="text-exs text-muted mt-0.5">{t("customDomain.dnsRecordHint")}</p>
                </div>
                <div className="text-xs">
                  <span className="text-subtle">2. TXT</span>
                  <div className="font-mono text-xs bg-surface p-1.5 rounded mt-0.5 text-body break-all">
                    _oh-verify.{currentDomain} → {verificationToken}
                    {result && (
                      <StatusBadge label={result.txtValid ? "OK" : "Missing"} color={result.txtValid ? "green" : "red"} size="xs" />
                    )}
                  </div>
                </div>
              </div>
              <p className="text-exs text-muted">{t("customDomain.dnsPropagation")}</p>
            </div>
          )}

          {/* The admin who skipped DNS still has to route the hostname */}
          {canSkipVerification && (
            <div className="bg-surface-hover rounded-lg p-3">
              <p className="text-xs text-muted">{t("customDomain.proxyReminder")}</p>
            </div>
          )}

          {/* Routing info */}
          {verified && (
            <div data-setting="custom-domain-routing" className="bg-surface-hover rounded-lg p-3 space-y-1.5">
              <p className="text-exs font-body-semibold text-subtle uppercase tracking-wider">{t("customDomain.routing")}</p>
              <div className="flex items-center gap-2 text-xs">
                <code className="text-exs text-primary bg-primary/5 px-1.5 py-0.5 rounded font-body-medium">{currentDomain}/</code>
                <span className="text-muted">→</span>
                <span className="text-body">
                  {portalAccess.portalEnabled ? <>{t("routing.portal")} {t("customDomain.thisWorkspace")}</> : t("routing.signIn")}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <code className="text-exs text-primary bg-primary/5 px-1.5 py-0.5 rounded font-body-medium">{currentDomain}/kb</code>
                <span className="text-muted">→</span>
                <span className="text-body">
                  {portalAccess.publicKbEnabled ? t("routing.publicKb") : portalAccess.portalEnabled ? t("routing.portalKbPrivate") : t("routing.signIn")}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <code className="text-exs text-primary bg-primary/5 px-1.5 py-0.5 rounded font-body-medium">{currentDomain}/tickets</code>
                <span className="text-muted">→</span>
                <span className="text-body">{t("routing.agentDashboard")}</span>
              </div>
              <a href={`https://${currentDomain}`} target="_blank" rel="noopener noreferrer" className="text-exs text-primary hover:underline inline-block mt-1">
                {t("customDomain.openPortal")} →
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
