import type { ReactNode } from "react";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { TranslationKey } from "@modules/app/i18n/translations";
import useExtensions from "@modules/app/extensions/useExtensions";
import type { WorkspaceFeature } from "../domain/workspace-features";

function LockIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.25" y="7" width="9.5" height="6.25" rx="1.25" />
      <path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2" />
    </svg>
  );
}

/** That the workspace does not have something, in a few words: an extension's, or the app's own. */
export function UnavailableFeatureLabel() {
  const { t } = useTranslation();
  const { unavailableFeatureLabel } = useExtensions();
  return <>{t((unavailableFeatureLabel ?? "feature.unavailable") as TranslationKey)}</>;
}

/** Beside a menu entry whose page is about something this workspace does not have. */
export function UnavailableFeatureMark() {
  const { t } = useTranslation();
  const { unavailableFeatureLabel } = useExtensions();
  const label = t((unavailableFeatureLabel ?? "feature.unavailable") as TranslationKey);
  return (
    <span title={label} className="ml-auto shrink-0 text-subtle">
      <LockIcon className="size-3.5" />
      <span className="sr-only">, {label}</span>
    </span>
  );
}

/**
 * On the page of a feature this workspace does not have: what it is, in one line, and what an
 * extension has to say about getting it. The same one everywhere.
 */
export function UnavailableFeatureNotice({ feature, slug, className }: { feature: WorkspaceFeature; slug: string; className?: string }) {
  const { t } = useTranslation();
  const { UnavailableFeatureDetails } = useExtensions();
  return (
    <div role="note" className={`flex items-start gap-3 rounded-lg border border-border-card bg-surface-hover px-4 py-3 ${className ?? ""}`}>
      <LockIcon className="size-4 mt-0.5 shrink-0 text-muted" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm text-body">{t(`feature.about.${feature}` as TranslationKey)}</p>
        {UnavailableFeatureDetails
          ? <UnavailableFeatureDetails feature={feature} workspaceSlug={slug} />
          : <p className="text-xs text-muted">{t("feature.unavailable")}</p>}
      </div>
    </div>
  );
}

/** What the workspace had set up of it: to be read, not changed. The controls in it are off. */
export function KeptSettings({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div>
      <p className="text-xs text-muted mb-3">{t("feature.kept")}</p>
      <fieldset disabled className="min-w-0 [&_input]:bg-surface-hover [&_input]:text-muted [&_input]:cursor-not-allowed">{children}</fieldset>
    </div>
  );
}
