import { notificationLabel, notificationTarget } from "../domain/notification-display";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import clsx from "clsx";
import Card from "@modules/app/modules/ui/components/Card/Card";
import { Notification } from "../domain/notification";
import {
  getNotifications,
  markAsRead,
  markAllAsRead,
  markAsUnread,
} from "../services/notification.service";
import NotificationReadToggle from "../components/NotificationReadToggle";
import useTranslation from "@modules/app/i18n/useTranslation";
import useNotificationDays from "../hooks/useNotificationDays";
import useNotificationScope from "../hooks/useNotificationScope";
import NotificationIcon from "../components/NotificationIcon";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import Button from "@modules/app/modules/ui/components/Button/Button";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { t, lang } = useTranslation();
  const days = useNotificationDays();
  const scope = useNotificationScope();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  // Where the loaded notifications end; null once the oldest is on screen
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetch = useCallback(async () => {
    if (!scope.ready) return;
    const res = await getNotifications(filter === "unread", null, scope.workspaces);
    setNotifications(res.notifications);
    setUnreadCount(res.unreadCount);
    setNextCursor(res.nextCursor);
  }, [filter, scope.ready, scope.workspaces]);

  const loadMore = async () => {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const res = await getNotifications(filter === "unread", nextCursor, scope.workspaces);
      // A notification already on screen (one that arrived meanwhile) is not shown twice
      setNotifications((prev) => [...prev, ...res.notifications.filter((n) => !prev.some((p) => p.id === n.id))]);
      setUnreadCount(res.unreadCount);
      setNextCursor(res.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetch();
  }, [fetch]);

  const handleClick = async (n: Notification) => {
    if (!n.isRead) {
      await markAsRead(n.id);
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)),
      );
    }
    const target = notificationTarget(n);
    if (target) navigate(target);
  };

  // Read or unread without opening it
  const toggleRead = async (n: Notification) => {
    if (n.isRead) await markAsUnread(n.id);
    else await markAsRead(n.id);
    setUnreadCount((c) => Math.max(0, c + (n.isRead ? 1 : -1)));
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: !n.isRead } : x)));
  };

  const handleMarkAllRead = async () => {
    await markAllAsRead(scope.workspaces);
    setUnreadCount(0);
    setNotifications((prev) => prev.map((x) => ({ ...x, isRead: true })));
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-body-bold text-heading">
          {t("notifications.title")}
        </h2>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="text-xs text-primary hover:underline cursor-pointer"
          >
            {t("notifications.markAllRead")}
          </button>
        )}
      </div>

      <div className="flex gap-2 mb-4">
        {(["all", "unread"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={clsx(
              "px-3 py-1.5 text-xs rounded-full cursor-pointer transition-colors",
              filter === f
                ? "bg-primary-600 text-on-primary"
                : "bg-surface border border-border-card text-muted hover:text-body",
            )}
          >
            {f === "all" ? t("notifications.filterAll") : t("notifications.filterUnread")}
            {f === "unread" && unreadCount > 0 && (
              <span className="ml-1.5 bg-white/20 px-1.5 py-0.5 rounded-full text-exs">
                {unreadCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <Card>
        {notifications.length === 0 ? (
          <EmptyState icon="notifications" title={t("emptyState.notifications.title")} description={t("emptyState.notifications.description")} />
        ) : (
          <div>
            {days.groups(notifications).map((group) => (
              <section key={group.day} aria-label={days.heading(group.day)}>
                {group.day && (
                  <h3 className="px-5 py-2 text-exs font-body-semibold text-subtle uppercase tracking-wide bg-surface-hover border-b border-border-row">
                    {days.heading(group.day)}
                  </h3>
                )}
                <div className="divide-y divide-border-row border-b border-border-row last:border-b-0">
            {group.items.map((n) => (
              <div
                key={n.id}
                className={clsx(
                  "group flex items-start gap-3 pr-4 transition-colors",
                  n.isRead ? "hover:bg-surface-hover" : "bg-surface-active hover:bg-surface-hover",
                )}
              >
              <button
                onClick={() => handleClick(n)}
                className="flex-1 min-w-0 text-left pl-5 py-4 flex gap-3 items-start cursor-pointer"
              >
                <NotificationIcon type={n.type} />
                <div className="flex-1 min-w-0">
                  <p
                    className={clsx(
                      "text-sm break-words",
                      n.isRead ? "text-muted" : "text-heading font-body-medium",
                    )}
                  >
                    {n.title}
                  </p>
                  <p className="text-exs text-subtle mt-1">
                    {notificationLabel(n, lang, t as (key: string) => string)}
                    {/* On a phone the time stays under the title; on wider screens it has its own column */}
                    {n.createdAt && <span className="sm:hidden"> · {days.time(n.createdAt)}</span>}
                  </p>
                </div>
                {n.createdAt && (
                  <span className="hidden sm:block shrink-0 text-exs text-subtle whitespace-nowrap mt-0.5 tabular-nums">{days.time(n.createdAt)}</span>
                )}
              </button>
              <div className="py-4">
                <NotificationReadToggle isRead={n.isRead} title={n.title} onToggle={() => toggleRead(n)} />
              </div>
              </div>
            ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </Card>
      {nextCursor && (
        <div className="flex justify-center mt-4">
          <Button size="sm" color="light" loading={loadingMore} onClick={loadMore}>{t("notifications.loadMore")}</Button>
        </div>
      )}
    </div>
  );
}
