import { useCallback } from "react";
import useUser from "@modules/user/hooks/useUser";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { DateFormatOption } from "@modules/app/utils/format-date";
import type { Notification } from "../domain/notification";
import { dayHeading, groupByDay, timeOf } from "../domain/notification-days";

/** Notifications by day, and the time of each, in the user's time zone and date order. */
export default function useNotificationDays() {
  const { user } = useUser();
  const { t } = useTranslation();
  const timezone = user?.timezone || "auto";
  const format = (user?.dateFormat as DateFormatOption) || "DD/MM/YYYY";

  const groups = useCallback((notifications: Notification[]) => groupByDay(notifications, (n) => n.createdAt, timezone), [timezone]);
  const heading = useCallback(
    (day: string) => dayHeading(day, { now: new Date(), timezone, format, t: t as (key: string) => string }),
    [timezone, format, t],
  );
  const time = useCallback((date: string) => timeOf(date, timezone), [timezone]);
  return { groups, heading, time };
}
