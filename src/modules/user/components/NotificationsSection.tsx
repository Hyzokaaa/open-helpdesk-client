import { useContext, useEffect, useState } from "react";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import NotificationEventsTable, { ChannelColumn } from "./NotificationEventsTable";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import {
  getNoticePreferences,
  getPreferences,
  updateNoticePreference,
  updatePreferences,
} from "@modules/notification/services/notification.service";
import { NoticeChannel, NoticeSetting, NotificationPreferences } from "@modules/notification/domain/notification";
import useTranslation from "@modules/app/i18n/useTranslation";
import { ConfigContext } from "@modules/app/context/config-context";
import { MyMatrixDto, getMyMatrix } from "@modules/notification/services/matrix-account.service";
import MatrixAccountCard from "./MatrixAccountCard";
import MatrixSetupCard from "./MatrixSetupCard";

export default function NotificationsSection() {
  const { t } = useTranslation();
  const { upgradeNotificationsEnabled } = useContext(ConfigContext);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  // Null while loading, or when it cannot be read: the page works without Matrix
  const [matrix, setMatrix] = useState<MyMatrixDto | null>(null);
  // Empty while loading or when they cannot be read: the ticket notices still work
  const [notices, setNotices] = useState<NoticeSetting[]>([]);

  const loadMatrix = () => getMyMatrix().then(setMatrix).catch(() => setMatrix(null));

  useEffect(() => {
    getPreferences().then(setPrefs);
    void loadMatrix();
    getNoticePreferences().then(setNotices).catch(() => setNotices([]));
  }, []);

  if (!prefs) return null;

  // Matrix is offered when a bot can write for a workspace the user is an agent of, or an account is already connected
  const showMatrix = !!matrix && (matrix.available || !!matrix.identity);
  const matrixVerified = matrix?.identity?.status === "verified";
  // The team sees the channel even with no bot yet, locked, so they know it exists; people who are only customers never see it
  const showMatrixChannel = showMatrix || !!matrix?.setup;
  const matrixOn = showMatrix && matrixVerified && prefs.matrixEnabled;
  // The new-version notice is not offered while the installation has it off altogether
  const offeredNotices = notices.filter((n) => n.key !== "upgrade-available" || upgradeNotificationsEnabled);

  const handleChange = async (key: string, value: boolean) => {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    try {
      await updatePreferences({ [key]: value });
    } catch {
      setPrefs(prefs);
      toast.error("Failed to update preferences");
    }
  };

  const handleNoticeChange = async (kind: string, channel: NoticeChannel, enabled: boolean) => {
    const before = notices;
    setNotices(notices.map((n) => (n.key === kind ? { ...n, channels: { ...n.channels, [channel]: { ...n.channels[channel], enabled } } } : n)));
    try {
      await updateNoticePreference(kind, channel, enabled);
    } catch {
      setNotices(before);
      toast.error("Failed to update preferences");
    }
  };

  // A column per channel the person has; a channel turned off keeps its column, its switches locked
  const columns: ChannelColumn[] = [
    { channel: "email", label: t("notifications.emailEnabled"), on: prefs.emailEnabled, available: true },
    { channel: "inApp", label: t("notifications.inAppEnabled"), on: prefs.inAppEnabled, available: true },
    ...(showMatrixChannel ? [{ channel: "matrix" as const, label: t("notifications.matrixEnabled"), on: matrixOn, available: matrixVerified }] : []),
  ];

  return (
    <div className="w-full space-y-4">
      <div>
        <h2 className="text-lg font-body-bold text-heading">{t("notifications.preferences")}</h2>
        <p className="text-sm text-muted mt-0.5">{t("notifications.lead")}</p>
      </div>

      {showMatrix && matrix && (
        <MatrixAccountCard
          matrix={matrix}
          onChange={(identity) => setMatrix({ ...matrix, identity })}
          onChatsChange={() => void loadMatrix()}
          onVerified={() => { if (!prefs.matrixEnabled) void handleChange("matrixEnabled", true); }}
        />
      )}
      {/* No bot yet: the team learns the channel exists and what it is missing */}
      {!showMatrix && matrix?.setup && <MatrixSetupCard setup={matrix.setup} />}

      <div data-setting="account-notifications">
        <Card className="p-5">
          <p className="text-sm font-body-semibold text-heading">{t("notifications.events")}</p>
          <p className="text-xs text-muted mt-1 mb-4">{t("notifications.eventsHint")}</p>

          <NotificationEventsTable
            prefs={prefs}
            notices={offeredNotices}
            columns={columns}
            installationBot={!!matrix?.installationBot}
            onChange={(key, value) => void handleChange(key, value)}
            onNoticeChange={(kind, channel, enabled) => void handleNoticeChange(kind, channel, enabled)}
          />
        </Card>
      </div>

      <div data-setting="account-bell-unread">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-sm font-body-semibold text-heading">{t("notifications.bellUnreadOnly")}</span>
              <span className="block text-xs text-muted mt-0.5">{t("notifications.bellUnreadOnlyHint")}</span>
            </span>
            <Switch
              checked={prefs.bellUnreadOnly}
              disabled={!prefs.inAppEnabled}
              onChange={(v) => handleChange("bellUnreadOnly", v)}
              label={t("notifications.bellUnreadOnly")}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
