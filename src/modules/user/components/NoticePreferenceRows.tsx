import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import InstallationBotMissing from "@modules/notification/components/InstallationBotMissing";
import useTranslation from "@modules/app/i18n/useTranslation";
import { NoticeChannel, NoticeSetting } from "@modules/notification/domain/notification";
import { noticeLabel } from "@modules/notification/domain/notification-display";

interface Props {
  notices: NoticeSetting[];
  /** The channels shown as columns, as in the ticket notices above */
  columns: Record<NoticeChannel, boolean>;
  /** Whether each channel is on: a column whose channel is off stays, its switches locked */
  channelOn?: Record<NoticeChannel, boolean>;
  /** Whether the installation has its own Matrix bot: its notices reach Matrix only through it */
  installationBot: boolean;
  onChange: (kind: string, channel: NoticeChannel, enabled: boolean) => void;
  /** Someone else's choices: the texts that speak of "you" read in the third person */
  other?: boolean;
}

const ORDER: NoticeChannel[] = ["email", "inApp", "matrix"];
const CHANNEL_LABELS: Record<NoticeChannel, string> = {
  email: "notifications.emailEnabled",
  inApp: "notifications.inAppEnabled",
  matrix: "notifications.matrixEnabled",
};

/**
 * The notices that are not about a ticket (someone joined the team…), as the server lists them:
 * the core's and an extension's alike. A channel that cannot be turned off shows on and locked;
 * an installation's notice shows Matrix off and locked, with a warning that leads to where the
 * installation's bot is connected, while it has none.
 */
export default function NoticePreferenceRows({ notices, columns, channelOn, installationBot, onChange, other }: Props) {
  const { t, lang } = useTranslation();
  if (notices.length === 0) return null;

  return (
    <>
      <p className="text-exs uppercase tracking-wider font-body-semibold text-muted px-3 pt-5 pb-2">{t("notifications.notices")}</p>
      <div className="divide-y divide-border-row border-t border-border-row">
        {notices.map((notice) => {
          const label = noticeLabel((other && notice.labelOther) || notice.label, lang);
          return (
            <div key={notice.key} className="flex items-center gap-2 px-3 py-2.5">
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-heading font-body-medium">{label}</span>
                <span className="block text-xs text-muted">{noticeLabel((other && notice.descriptionOther) || notice.description, lang)}</span>
              </span>
              {ORDER.filter((channel) => columns[channel]).map((channel) => {
                const { enabled, mandatory } = notice.channels[channel];
                const channelLabel = `${label} · ${t(CHANNEL_LABELS[channel] as never)}`;
                if (channel === "matrix" && notice.audience === "system-admins" && !installationBot) {
                  return (
                    <div key={channel} className="relative w-24 shrink-0 flex items-center justify-center">
                      <Switch checked={false} disabled focusableWhenDisabled onChange={() => undefined} label={`${channelLabel} · ${t("notifications.noInstallationBot")}`} />
                      {/* Beside the switch, which stays in line with the column */}
                      <span className="absolute -right-2.5">
                        <InstallationBotMissing />
                      </span>
                    </div>
                  );
                }
                return (
                  <div key={channel} className="w-24 shrink-0 flex justify-center" title={mandatory ? t("notifications.mandatory") : undefined}>
                    <Switch
                      checked={enabled}
                      disabled={mandatory || channelOn?.[channel] === false}
                      onChange={(value) => onChange(notice.key, channel, value)}
                      label={`${channelLabel}${mandatory ? ` · ${t("notifications.mandatory")}` : ""}`}
                    />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </>
  );
}
