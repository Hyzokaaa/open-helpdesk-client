import { useEffect, useId, useState } from "react";
import { toast } from "react-toastify";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import InstallationBotMissing from "@modules/notification/components/InstallationBotMissing";
import useTranslation from "@modules/app/i18n/useTranslation";
import useExtensions from "@modules/app/extensions/useExtensions";
import SystemVersionInfo from "../components/SystemVersionInfo";
import ChangelogNews from "../components/ChangelogNews";
import { upgradeChannels, withUpgradeChannel, type UpgradeChannel } from "../domain/upgrade-notify";
import {
  getNotificationSettings,
  updateNotificationSettings,
  type SystemNotificationSettings,
} from "../services/notification-settings.service";
import { getSystemMatrixBot } from "@modules/workspace/services/matrix.service";

export default function AdminUpdatesPage() {
  const { t } = useTranslation();
  const { UpdatesHeader } = useExtensions();
  const [settings, setSettings] = useState<SystemNotificationSettings | null>(null);
  // Matrix goes only by the installation's bot: without one its switch stays off and says why
  const [matrixBot, setMatrixBot] = useState(false);
  const id = useId();

  useEffect(() => {
    getNotificationSettings().then(setSettings).catch(() => {});
    getSystemMatrixBot().then((bot) => setMatrixBot(!!bot)).catch(() => setMatrixBot(false));
  }, []);

  const handleChange = async (channel: UpgradeChannel, on: boolean) => {
    if (!settings) return;
    const updated = withUpgradeChannel(settings, channel, on);
    setSettings(updated);
    try {
      await updateNotificationSettings(updated);
    } catch {
      setSettings(settings);
      toast.error(t("common.saveError"));
    }
  };

  const channels = settings ? upgradeChannels(settings) : null;

  return (
    <div className="w-full">
      <h2 className="text-lg font-body-bold text-heading mb-6">
        {t("sidebar.adminUpdates")}
      </h2>

      {/* Wide screens: what is installed and the notices on the left, what's new beside it */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-8 items-start">
      <div className="min-w-0">
      {UpdatesHeader && <UpdatesHeader />}

      <SystemVersionInfo basedOn={!!UpdatesHeader} />

      {channels && (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-border-card bg-surface px-4 py-3">
          <p className="mr-auto text-sm font-body-semibold text-heading">{t("admin.upgradeNotify")}</p>
          {/* The switches wrap together, never one alone */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Switch checked={channels.email} onChange={(v) => handleChange("email", v)} labelledBy={`${id}-email`} />
              <span id={`${id}-email`} className="text-sm text-body">{t("admin.upgradeByEmail")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={channels.inApp} onChange={(v) => handleChange("inApp", v)} labelledBy={`${id}-in-app`} />
              <span id={`${id}-in-app`} className="text-sm text-body">{t("admin.upgradeInTheApp")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                checked={matrixBot && channels.matrix}
                disabled={!matrixBot}
                focusableWhenDisabled
                onChange={(v) => handleChange("matrix", v)}
                labelledBy={`${id}-matrix`}
                describedBy={matrixBot ? undefined : `${id}-matrix-why`}
              />
              <span id={`${id}-matrix`} className="text-sm text-body">{t("admin.upgradeOnMatrix")}</span>
              {!matrixBot && (
                <InstallationBotMissing />
              )}
              {!matrixBot && <span id={`${id}-matrix-why`} className="sr-only">{t("notifications.noInstallationBot")}</span>}
            </div>
          </div>
        </div>
      )}
      </div>

      <div className="min-w-0 xl:[&>*]:mt-0">
        <ChangelogNews />
      </div>
      </div>
    </div>
  );
}
