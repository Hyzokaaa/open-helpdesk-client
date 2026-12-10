import { useEffect, useState } from "react";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useTranslation from "@modules/app/i18n/useTranslation";
import { getVersionInfo, type VersionInfo } from "../services/version.service";
import { APP_VERSION } from "@modules/app/domain/constants/app-version";
import { buildOf, summarizeInstall, withoutBuild } from "../domain/version";

interface Props {
  /**
   * The core is the base of another product (the cloud), whose own versions are shown above:
   * label it as such, and say a newer core arrives by redeploying that product.
   */
  basedOn?: boolean;
}

export default function SystemVersionInfo({ basedOn = false }: Props) {
  const { t } = useTranslation();
  const [info, setInfo] = useState<VersionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const clientVersion = APP_VERSION;

  useEffect(() => {
    getVersionInfo(clientVersion)
      .then(setInfo)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center py-6"><Spinner width={20} /></div>;
  if (error || !info) return <p className="text-sm text-muted py-4">{t("admin.versionError")}</p>;

  const latest = info.latestRelease?.product ?? null;
  const summary = summarizeInstall(info.backend, clientVersion, info.currentProduct, latest);

  const components = [
    { name: "Backend", version: info.backend, release: info.latestRelease?.components.backend ?? null },
    { name: "Client", version: clientVersion, release: info.latestRelease?.components.client ?? null },
  ];

  return (
    <div className="rounded-lg border border-border-card bg-surface">
      {/* One number for the whole install and where it stands; the components' own numbers are in the details */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <p className="mr-auto text-sm text-body">
          {t(basedOn ? "admin.versionBasedOn" : "admin.versionInstalled")}{" "}
          <span className="font-body-bold text-heading">Open Helpdesk v{summary.version}</span>
          {summary.state === "experimental" && (
            <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-800 dark:bg-blue-900/40 dark:text-blue-200">
              {t("admin.versionExperimentalTag")}
            </span>
          )}
        </p>

        {summary.state === "up-to-date" && (
          <p className="text-sm text-green-700 dark:text-green-400">✓ {t("admin.versionUpToDate")}</p>
        )}
        {summary.state === "behind" && info.latestRelease && (
          <p className="text-sm text-amber-800 dark:text-amber-300">
            <span className="font-body-bold">v{latest}</span> {t("admin.versionAvailable")}
            {basedOn && <> {t("admin.versionRedeployHint")}</>}{" "}
            <a
              href={info.latestRelease.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-amber-900 dark:hover:text-amber-200"
            >
              {t("admin.versionViewRelease")}
            </a>
          </p>
        )}
      </div>

      {summary.state === "experimental" && latest && (
        <p className="-mt-2 px-4 pb-3 text-xs text-muted">{t("admin.versionAheadOf").replace("{latest}", latest)}</p>
      )}
      {summary.state === "unmatched" && (
        <p className="-mt-2 px-4 pb-3 text-xs text-muted">{t("admin.versionUnmatched")}</p>
      )}

      <details className="group border-t border-border-card">
        <summary className="cursor-pointer select-none px-4 py-2 text-xs font-body-semibold text-subtle hover:text-heading">
          {t("admin.versionDetails")}
        </summary>
        <table className="w-full border-t border-border-card">
          <thead>
            <tr className="border-b border-border-card bg-surface-hover">
              <th className="px-4 py-2 text-left text-xs font-body-semibold text-subtle uppercase">{t("admin.versionComponent")}</th>
              <th className="px-4 py-2 text-left text-xs font-body-semibold text-subtle uppercase">{t("admin.versionCurrent")}</th>
              <th className="px-4 py-2 text-left text-xs font-body-semibold text-subtle uppercase">
                {latest ? `${t("admin.versionRelease")} (v${latest})` : t("admin.versionRelease")}
              </th>
            </tr>
          </thead>
          <tbody>
            {components.map((c, i) => {
              const build = buildOf(c.version);
              return (
                <tr key={c.name} className={i < components.length - 1 ? "border-b border-border-row" : undefined}>
                  <td className="px-4 py-2.5 text-sm font-body-medium text-heading">{c.name}</td>
                  <td className="px-4 py-2.5 text-sm text-body font-mono whitespace-nowrap">
                    v{withoutBuild(c.version)}
                    {build && <span className="text-muted"> · {build}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-sm text-muted font-mono whitespace-nowrap">{c.release ? `v${c.release}` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>
    </div>
  );
}
