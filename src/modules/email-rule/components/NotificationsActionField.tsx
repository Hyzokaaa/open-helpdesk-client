import type { ReactNode } from "react";
import useTranslation from "@modules/app/i18n/useTranslation";
import NoticeChoiceEditor from "@modules/shared/components/NoticeChoiceEditor";
import { CUSTOMER_NOTICE_KINDS } from "@modules/shared/domain/customer-notices";
import { CUSTOMER_NOTICE_WAYS, TEAM_NOTICE_EVENTS, TEAM_NOTICE_WAYS } from "@modules/shared/domain/notice-choice";
import { notificationSettingsOf, type NotificationSettings, type RuleAction } from "../domain/rule-actions";

interface Props {
  action: RuleAction;
  onChange: (settings: NotificationSettings) => void;
  /** The name of the row, for the controls that have no visible label of their own. */
  ariaLabel: string;
}

/** The items of each side's editor, named. */
export function noticeItems(t: (key: any) => string) {
  return {
    customerEvents: CUSTOMER_NOTICE_KINDS.map((key) => ({ key, label: t(`customerNotices.kind.${key}`) })),
    customerWays: CUSTOMER_NOTICE_WAYS.map((key) => ({ key, label: t(`noticeChoice.way.${key}`), ...(key === "inApp" && { hint: t("noticeChoice.way.inApp.customerHint") }) })),
    teamEvents: TEAM_NOTICE_EVENTS.map((key) => ({ key, label: t(`noticeChoice.teamEvent.${key}`) })),
    teamWays: TEAM_NOTICE_WAYS.map((key) => ({ key, label: t(`noticeChoice.way.${key}`) })),
  };
}

/**
 * What a notifications action tells each side of the ticket: its customers and its agents, each
 * with the same three choices (all, select, none) and the ways.
 */
export default function NotificationsActionField({ action, onChange, ariaLabel }: Props) {
  const { t } = useTranslation();
  const settings = notificationSettingsOf(action);
  const items = noticeItems(t);

  const row = (label: string, control: ReactNode) => (
    <div className="flex items-start gap-2">
      <span className="w-28 shrink-0 text-xs text-muted pt-2">{label}</span>
      <div className="flex-1 min-w-0">{control}</div>
    </div>
  );

  return (
    <div className="flex-1 min-w-0 space-y-3" data-notifications-action>
      {row(t("emailRules.notificationsCustomers"), (
        <NoticeChoiceEditor
          value={settings.customer}
          onChange={(customer) => onChange({ ...settings, customer })}
          events={items.customerEvents}
          ways={items.customerWays}
          ariaLabel={`${ariaLabel} · ${t("emailRules.notificationsCustomers")}`}
        />
      ))}
      {row(t("emailRules.notificationsAgents"), (
        <NoticeChoiceEditor
          value={settings.team}
          onChange={(team) => onChange({ ...settings, team })}
          events={items.teamEvents}
          ways={items.teamWays}
          ariaLabel={`${ariaLabel} · ${t("emailRules.notificationsAgents")}`}
        />
      ))}
    </div>
  );
}
