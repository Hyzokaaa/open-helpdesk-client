import { Link } from "react-router";
import useTranslation from "@modules/app/i18n/useTranslation";

/**
 * What a member sees of a workspace the installation's administrators suspended: that it is, why
 * when they said, and the way back to their other workspaces. Nothing of its content.
 */
export default function WorkspaceSuspendedScreen({ reason, showBack = true }: { reason: string | null; showBack?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-1 items-center justify-center p-6" role="alert">
      <div className="max-w-md text-center">
        <h1 className="mb-2 text-xl font-body-bold text-heading">{t("workspaceSuspended.title")}</h1>
        <p className="mb-4 text-sm text-muted">{t("workspaceSuspended.message")}</p>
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
