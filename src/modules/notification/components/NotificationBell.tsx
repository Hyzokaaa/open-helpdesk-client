import { notificationLabel, notificationTarget, unreadBadge } from "../domain/notification-display";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import clsx from "clsx";
import { Notification } from "../domain/notification";
import {
  getNotifications,
  getUnreadCount,
  getPreferences,
  markAsRead,
  markAllAsRead,
  markAsUnread,
  NOTIFICATIONS_READ_CHANGED,
} from "../services/notification.service";
import NotificationReadToggle from "./NotificationReadToggle";
import useTranslation from "@modules/app/i18n/useTranslation";
import useNotificationDays from "../hooks/useNotificationDays";
import useNotificationScope from "../hooks/useNotificationScope";
import NotificationIcon from "./NotificationIcon";

export default function NotificationBell() {
  const navigate = useNavigate();
  const { t, lang } = useTranslation();
  const days = useNotificationDays();
  // On a custom domain, only its own workspaces' notifications
  const scope = useNotificationScope();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const bellUnreadOnly = useRef(false);
  const ref = useRef<HTMLDivElement>(null);
  const badge = unreadBadge(unreadCount);

  const fetchCount = useCallback(async () => {
    try {
      if (!scope.ready) return;
      const count = await getUnreadCount(scope.workspaces);
      setUnreadCount(count);
    } catch {
      // silent
    }
  }, [scope.ready, scope.workspaces]);

  const fetchNotifications = useCallback(async () => {
    try {
      if (!scope.ready) return;
      const res = await getNotifications(bellUnreadOnly.current, null, scope.workspaces);
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // silent
    }
  }, [scope.ready, scope.workspaces]);

  // Poll unread count every 30s
  useEffect(() => {
    fetchCount();
    const interval = setInterval(fetchCount, 30000);
    return () => clearInterval(interval);
  }, [fetchCount]);

  // Read or unread anywhere else (the page): the count catches up at once, not at the next poll
  useEffect(() => {
    window.addEventListener(NOTIFICATIONS_READ_CHANGED, fetchCount);
    return () => window.removeEventListener(NOTIFICATIONS_READ_CHANGED, fetchCount);
  }, [fetchCount]);

  // Reload prefs + notifications when dropdown opens
  useEffect(() => {
    if (open) {
      getPreferences().then((p) => {
        bellUnreadOnly.current = p.bellUnreadOnly;
        fetchNotifications();
      });
    }
  }, [open, fetchNotifications]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleClick = async (n: Notification) => {
    if (!n.isRead) {
      await markAsRead(n.id);
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)),
      );
    }
    setOpen(false);
    const target = notificationTarget(n);
    if (target) navigate(target);
  };

  const toggleRead = async (n: Notification) => {
    if (n.isRead) await markAsUnread(n.id);
    else await markAsRead(n.id);
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: !n.isRead } : x)));
  };

  const handleMarkAllRead = async () => {
    await markAllAsRead(scope.workspaces);
    setUnreadCount(0);
    setNotifications((prev) => prev.map((x) => ({ ...x, isRead: true })));
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-label={unreadCount > 0 ? t("notifications.bellUnread").replace("{count}", String(unreadCount)) : t("notifications.title")}
        aria-expanded={open}
        className="w-8 h-8 flex items-center justify-center rounded-button border border-border-input bg-surface hover:bg-surface-hover transition-all duration-300 cursor-pointer text-muted hover:text-body relative"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {badge && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 left-[20px] min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] leading-none font-body-semibold tabular-nums border-2 border-surface"
          >
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-surface border border-border-card rounded-lg shadow-lg z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-card">
            <p className="text-sm font-body-semibold text-heading">
              {t("notifications.title")}
            </p>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-exs text-primary hover:underline cursor-pointer"
              >
                {t("notifications.markAllRead")}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-auto">
            {notifications.length === 0 ? (
              <p className="text-sm text-muted text-center py-8">
                {t("notifications.empty")}
              </p>
            ) : (
              days.groups(notifications).map((group) => (
                <section key={group.day} aria-label={days.heading(group.day)}>
                {group.day && (
                  <h3 className="px-4 py-1.5 text-[10px] font-body-semibold text-subtle uppercase tracking-wide bg-surface-hover border-b border-border-row">
                    {days.heading(group.day)}
                  </h3>
                )}
                {group.items.map((n) => (
                <div
                  key={n.id}
                  className={clsx(
                    "group flex items-start gap-2 pr-3 transition-colors border-b border-border-row",
                    n.isRead ? "hover:bg-surface-hover" : "bg-surface-active hover:bg-surface-hover",
                  )}
                >
                <button
                  onClick={() => handleClick(n)}
                  className="flex-1 min-w-0 text-left pl-4 py-3 flex gap-3 items-start cursor-pointer"
                >
                  <NotificationIcon type={n.type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-exs text-subtle">
                      {notificationLabel(n, lang, t as (key: string) => string)}
                    </p>
                    <p
                      className={clsx(
                        "text-xs line-clamp-2 break-words",
                        n.isRead ? "text-muted" : "text-heading font-body-medium",
                      )}
                    >
                      {n.title}
                    </p>
                    <p className="text-exs text-subtle mt-0.5">
                      {n.createdAt ? days.time(n.createdAt) : ""}
                    </p>
                  </div>
                </button>
                <div className="py-3">
                  <NotificationReadToggle isRead={n.isRead} title={n.title} onToggle={() => toggleRead(n)} />
                </div>
                </div>
                ))}
                </section>
              ))
            )}
          </div>

          <button
            onClick={() => { setOpen(false); navigate("/dashboard/notifications"); }}
            className="w-full text-center py-2.5 text-exs text-primary hover:bg-surface-hover cursor-pointer border-t border-border-card"
          >
            {t("notifications.viewAll")}
          </button>
        </div>
      )}
    </div>
  );
}
