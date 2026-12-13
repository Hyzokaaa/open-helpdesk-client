import { ReactNode } from "react";
import useTranslation from "@modules/app/i18n/useTranslation";

interface Props {
  /** The bot that writes the notices; null when there is none, shown as such. */
  bot: { userId: string; homeserverUrl: string; tokenReadable?: boolean } | null;
  /** Whose bot it is (this workspace's own, the installation's), or what having none means. */
  kind: string;
  /** Anything more under the bot: a note, the result of a test. */
  children?: ReactNode;
  actions?: ReactNode;
}

/**
 * The bot of a Matrix settings page, the same in the workspace's and the installation's: who it is,
 * whose it is and on which server, so nobody has to guess which bot writes the notices.
 */
export default function MatrixBotCard({ bot, kind, children, actions }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border-card bg-surface">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${bot ? "bg-green-500" : "bg-gray-400"}`} />
        <div className="min-w-0">
          <p className="text-sm text-body font-body-medium truncate">{bot?.userId ?? t("matrix.noBotTitle")}</p>
          <p className="text-exs text-muted">{kind}</p>
          {bot && <p className="text-exs text-muted truncate">{t("matrix.serverUrl")}: {bot.homeserverUrl}</p>}
          {bot?.tokenReadable === false && <p className="text-exs text-amber-700 dark:text-amber-300 mt-1">{t("matrix.tokenUnreadable")}</p>}
          {children}
        </div>
      </div>
      {actions && <div className="flex gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
