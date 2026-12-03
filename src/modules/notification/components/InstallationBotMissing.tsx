import { Link } from "react-router";
import Tooltip from "@modules/app/modules/ui/components/Tooltip/Tooltip";
import useTranslation from "@modules/app/i18n/useTranslation";

/** Where the installation's Matrix bot is connected. */
export const SYSTEM_MATRIX_SETTINGS = "/dashboard/admin/settings/matrix";

/**
 * The (!) beside a Matrix switch that stays off because the installation has no bot: it says why
 * on hover and takes a system admin to where the bot is connected.
 */
export default function InstallationBotMissing() {
  const { t } = useTranslation();
  const why = t("notifications.noInstallationBot");
  return (
    <Tooltip text={why}>
      <Link
        to={SYSTEM_MATRIX_SETTINGS}
        aria-label={why}
        className="w-4 h-4 rounded-full bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:hover:bg-amber-900/70 text-[10px] font-body-bold flex items-center justify-center select-none focus-visible:outline-2 focus-visible:outline-primary"
      >
        !
      </Link>
    </Tooltip>
  );
}
