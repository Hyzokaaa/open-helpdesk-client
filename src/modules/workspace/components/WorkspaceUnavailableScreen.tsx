import { Link } from "react-router";
import useTranslation from "@modules/app/i18n/useTranslation";

/**
 * What somebody sees instead of a workspace they cannot open: one the installation's
 * administrators suspended (why, when they said), or an address that leads to no workspace of
 * theirs. Nothing of its content, and the way back to their other workspaces.
 */
export default function WorkspaceUnavailableScreen({
  kind,
  reason = null,
  showBack = true,
}: {
  kind: "suspended" | "not-found";
  reason?: string | null;
  showBack?: boolean;
}) {
  const { t } = useTranslation();
  const texts = kind === "suspended"
    ? { title: t("workspaceSuspended.title"), message: t("workspaceSuspended.message") }
    : { title: t("workspaceNotFound.title"), message: t("workspaceNotFound.message") };
  return (
    <div className="flex flex-1 items-center justify-center p-6" role="alert">
      <div className="max-w-md text-center">
        <h1 className="mb-2 text-xl font-body-bold text-heading">{texts.title}</h1>
        <p className="mb-4 text-sm text-muted">{texts.message}</p>
        {reason && (
          <p className="mb-6 rounded-lg border border-border-card bg-surface px-4 py-3 text-left text-sm text-body">
            <span className="font-body-semibold text-heading">{t("workspaceSuspended.reason")}</span> {reason}
          </p>
        )}
        {showBack && (
          <Link to="/dashboard" className="text-sm font-body-semibold text-primary-600 hover:underline">
            {t("workspaceSuspended.back")}
          </Link>
        )}
      </div>
    </div>
  );
}
