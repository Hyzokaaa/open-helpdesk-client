import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import useTranslation from "@modules/app/i18n/useTranslation";
import { NoticeChannel, NoticeSetting, NotificationPreferences } from "@modules/notification/domain/notification";
import NoticePreferenceRows from "./NoticePreferenceRows";

const EVENT_KEYS = [
  { key: "TicketCreated", labelKey: "notifications.ticketCreated" },
  { key: "TicketAssigned", labelKey: "notifications.ticketAssigned" },
  { key: "StatusChanged", labelKey: "notifications.statusChanged" },
  // In-app only: a call to action for admins and supervisors, there is no email for it
  { key: "TicketUnassigned", labelKey: "notifications.ticketUnassigned", inAppOnly: true },
  // For admins and supervisors: a customer answered a ticket nobody on the team owns or follows
  { key: "UnattendedReply", labelKey: "notifications.unattendedReply" },
  { key: "CommentCreated", labelKey: "notifications.commentCreated" },
  // For the team: a mention arrives instead of the comment, on each channel turned on here
  { key: "Mentioned", labelKey: "notifications.mentioned" },
  { key: "TransferRequest", labelKey: "notifications.transferRequest" },
  // Not an event: whether the rows above also reach the person for what they did themselves
  { key: "OwnActions", labelKey: "notifications.ownActions" },
  // In-app only: tells whoever invited someone that the link stopped working
  { key: "InvitationExpired", labelKey: "notifications.invitationExpired", inAppOnly: true, noMatrix: true },
] as const;

const OTHER_KEYS = new Set([
  "notifications.ticketAssigned", "notifications.mentioned",
  "notifications.ticketCreatedDesc", "notifications.ticketAssignedDesc", "notifications.statusChangedDesc",
  "notifications.commentCreatedDesc", "notifications.mentionedDesc", "notifications.transferRequestDesc", "notifications.invitationExpiredDesc",
  "notifications.ownActions", "notifications.ownActionsDesc",
]);

const EMAIL_ONLY_KEYS = [
  { key: "emailCsatSurvey", labelKey: "notifications.csatSurvey" },
] as const;

export interface ChannelColumn {
  channel: NoticeChannel;
  label: string;
  /** The whole channel is on: its rows can be changed. */
  on: boolean;
  /** Its whole-channel switch can be changed (Matrix needs a verified account). */
  available: boolean;
}

interface Props {
  prefs: NotificationPreferences;
  notices: NoticeSetting[];
  columns: ChannelColumn[];
  installationBot: boolean;
  /** Someone else's choices: the rows speak of them ("Assigned to them"), not of "me". */
  other?: boolean;
  /** Read-only: every switch shown, none can be changed. */
  readOnly?: boolean;
  onChange: (key: string, value: boolean) => void;
  onNoticeChange: (kind: string, channel: NoticeChannel, enabled: boolean) => void;
}

/** Which notices reach a person on each channel: the whole channel, each ticket event, the other notices. */
export default function NotificationEventsTable({ prefs, notices, columns, installationBot, other, readOnly, onChange, onNoticeChange }: Props) {
  const { t } = useTranslation();
  // The texts that change for someone else; the rest read the same
  const say = (key: string) => t((other && OTHER_KEYS.has(key) ? `${key}Other` : key) as never);
  const masterKey = { email: "emailEnabled", inApp: "inAppEnabled", matrix: "matrixEnabled" } as const;
  const cell = "w-24 shrink-0 flex justify-center";
  const none = <span aria-hidden="true" className="text-subtle">—</span>;
  const on = (channel: NoticeChannel) => columns.find((c) => c.channel === channel)?.on ?? false;

  return (
    <div className="relative">
    <div aria-hidden="true" className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-8 z-10 bg-gradient-to-l from-surface to-transparent" />
    <div className="overflow-x-auto">
    <div role="table" aria-label={t("notifications.events")} className="text-sm min-w-[30rem]">
      <div role="row" className="flex items-center gap-2 px-3 pb-2">
        <span role="columnheader" className="flex-1" />
        {columns.map((c) => (
          <span key={c.channel} role="columnheader" className="w-24 shrink-0 text-center text-exs uppercase tracking-wider font-body-semibold text-muted">
            {c.label}
          </span>
        ))}
      </div>

      {/* The whole channel: off here silences every row below on it */}
      <div role="row" className="flex items-center gap-2 px-3 py-3 rounded-lg bg-surface-hover">
        <span role="cell" className="flex-1 min-w-0">
          <span className="block font-body-semibold text-heading">{t("notifications.wholeChannel")}</span>
          <span className="block text-xs text-muted">{t("notifications.wholeChannelHint")}</span>
        </span>
        {columns.map((c) => (
          <span key={c.channel} role="cell" className={cell}>
            <Switch
              checked={c.on}
              disabled={readOnly || !c.available}
              focusableWhenDisabled
              onChange={(v) => onChange(masterKey[c.channel], v)}
              label={`${t("notifications.wholeChannel")} · ${c.label}`}
            />
          </span>
        ))}
      </div>

      <div className="divide-y divide-border-row">
        {EVENT_KEYS.map(({ key, labelKey, ...rest }) => (
          <div key={key} role="row" className="flex items-center gap-2 px-3 py-2.5">
            <span role="cell" className="flex-1 min-w-0">
              <span className="block text-heading font-body-medium">{say(labelKey)}</span>
              <span className="block text-xs text-muted">{say(`${labelKey}Desc`)}</span>
            </span>
            {columns.map((c) => {
              const missing = (c.channel === "email" && "inAppOnly" in rest) || (c.channel === "matrix" && ("noMatrix" in rest || !c.available));
              const prefKey = `${c.channel}${key}`;
              return (
                <span key={c.channel} role="cell" className={cell}>
                  {missing ? none : (
                    <Switch
                      checked={prefs[prefKey as keyof NotificationPreferences] as boolean}
                      disabled={readOnly || !c.on}
                      onChange={(v) => onChange(prefKey, v)}
                      label={`${t(labelKey)} · ${c.label}`}
                    />
                  )}
                </span>
              );
            })}
          </div>
        ))}

        {EMAIL_ONLY_KEYS.map(({ key, labelKey }) => (
          <div key={key} role="row" className="flex items-center gap-2 px-3 py-2.5">
            <span role="cell" className="flex-1 min-w-0">
              <span className="block text-heading font-body-medium">{t(labelKey)}</span>
              <span className="block text-xs text-muted">{t("notifications.emailOnly")}</span>
            </span>
            {columns.map((c) => (
              <span key={c.channel} role="cell" className={cell}>
                {c.channel !== "email" ? none : (
                  <Switch
                    checked={prefs[key as keyof NotificationPreferences] as boolean}
                    disabled={readOnly || !c.on}
                    onChange={(v) => onChange(key, v)}
                    label={`${t(labelKey)} · ${c.label}`}
                  />
                )}
              </span>
            ))}
          </div>
        ))}
      </div>

      <NoticePreferenceRows
        notices={notices}
        columns={{ email: columns.some((c) => c.channel === "email"), inApp: columns.some((c) => c.channel === "inApp"), matrix: columns.some((c) => c.channel === "matrix") }}
        channelOn={readOnly ? { email: false, inApp: false, matrix: false } : { email: on("email"), inApp: on("inApp"), matrix: on("matrix") }}
        installationBot={installationBot}
        onChange={onNoticeChange}
        other={other}
      />
    </div>
    </div>
    </div>
  );
}
