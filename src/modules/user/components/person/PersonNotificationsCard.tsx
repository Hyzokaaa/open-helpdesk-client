import { ReactNode, useContext, useEffect, useState } from "react";
import { toast } from "react-toastify";
import useTranslation from "@modules/app/i18n/useTranslation";
import { ConfigContext } from "@modules/app/context/config-context";
import { NoticeChannel } from "@modules/notification/domain/notification";
import {
  PersonNotifications,
  getPersonNotifications,
  updatePersonNotice,
  updatePersonPreferences,
} from "@modules/notification/services/notification.service";
import NotificationEventsTable, { ChannelColumn } from "../NotificationEventsTable";
import { SettingCard } from "./PersonParts";

interface Props {
  /** Where the person lives for this admin: `/workspaces/<slug>/members/<id>` or `/users/<id>`. */
  base: string;
  /** Changeable; otherwise shown as they are, with `lock` saying why. */
  editable: boolean;
  lock?: ReactNode;
}

/**
 * Which notices reach the person on each channel, as an admin sees and changes them. Matrix shows
 * only while the person has it on, and can only be switched off here: connecting it is theirs.
 */
export default function PersonNotificationsCard({ base, editable, lock }: Props) {
  const { t } = useTranslation();
  const { upgradeNotificationsEnabled } = useContext(ConfigContext);
  const [data, setData] = useState<PersonNotifications | null>(null);
  const [failed, setFailed] = useState(false);
  // Matrix keeps its column once shown, locked after it is turned off
  const [hadMatrix, setHadMatrix] = useState(false);

  useEffect(() => {
    let alive = true;
    getPersonNotifications(base)
      .then((d) => { if (!alive) return; setData(d); setHadMatrix(d.preferences.matrixEnabled); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [base]);

  if (failed) return null;

  const prefs = data?.preferences;
  const columns: ChannelColumn[] = prefs ? [
    { channel: "email", label: t("notifications.emailEnabled"), on: prefs.emailEnabled, available: true },
    { channel: "inApp", label: t("notifications.inAppEnabled"), on: prefs.inAppEnabled, available: true },
    ...(hadMatrix ? [{ channel: "matrix" as const, label: t("notifications.matrixEnabled"), on: prefs.matrixEnabled, available: prefs.matrixEnabled }] : []),
  ] : [];

  const handleChange = async (key: string, value: boolean) => {
    if (!data) return;
    const before = data;
    setData({ ...data, preferences: { ...data.preferences, [key]: value } });
    try {
      const preferences = await updatePersonPreferences(base, { [key]: value });
      setData((d) => (d ? { ...d, preferences } : d));
    } catch {
      setData(before);
      toast.error(t("person.saveError"));
    }
  };

  const handleNoticeChange = async (kind: string, channel: NoticeChannel, enabled: boolean) => {
    if (!data) return;
    const before = data;
    setData({ ...data, notices: data.notices.map((n) => (n.key === kind ? { ...n, channels: { ...n.channels, [channel]: { ...n.channels[channel], enabled } } } : n)) });
    try {
      await updatePersonNotice(base, kind, channel, enabled);
    } catch {
      setData(before);
      toast.error(t("person.saveError"));
    }
  };

  return (
      <SettingCard title={t("notifications.preferences")} hint={t("person.notificationsHint")} lock={editable ? undefined : lock}>
        {!data || !prefs ? (
          <div className="h-40 rounded bg-surface-hover animate-pulse" aria-busy="true" />
        ) : (
          <div className="-mx-3">
            <NotificationEventsTable
              prefs={prefs}
              notices={data.notices.filter((n) => n.key !== "upgrade-available" || upgradeNotificationsEnabled)}
              columns={columns}
              installationBot
              other
              readOnly={!editable}
              onChange={(key, value) => void handleChange(key, value)}
              onNoticeChange={(kind, channel, enabled) => void handleNoticeChange(kind, channel, enabled)}
            />
          </div>
        )}
      </SettingCard>
  );
}
