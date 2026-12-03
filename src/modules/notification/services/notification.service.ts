import { http } from "@modules/app/modules/http/domain/http";
import { scopeParams } from "../domain/notification-scope";
import { NoticeChannel, NoticeSetting, Notification, NotificationPreferences } from "../domain/notification";

interface NotificationsResponse {
  notifications: Notification[];
  unreadCount: number;
  /** Passed back as `before` to load the older ones; null when there are no more (older servers send none). */
  nextCursor: string | null;
}

interface ListResponse {
  unreadCount: number;
  notifications: Notification[];
  nextCursor?: string | null;
}

/** The newest notifications, or with `before` the ones older than where the last page ended. */
export async function getNotifications(
  unreadOnly = false,
  before?: string | null,
  /** On a custom domain, its workspaces' slugs: only their notifications. */
  workspaces?: string[] | null,
): Promise<NotificationsResponse> {
  const res = await http.get<ListResponse>("/notifications", {
    params: { unreadOnly, ...(before ? { before } : {}), ...scopeParams(workspaces) },
  });
  return {
    notifications: res.data.notifications,
    unreadCount: res.data.unreadCount,
    nextCursor: res.data.nextCursor ?? null,
  };
}

export async function getUnreadCount(workspaces?: string[] | null): Promise<number> {
  const res = await http.get<ListResponse>("/notifications", {
    params: { unreadOnly: true, ...scopeParams(workspaces) },
  });
  return res.data.unreadCount;
}

/** Fired on the window when a notification is read or unread, so the bell and the page catch up at once. */
export const NOTIFICATIONS_READ_CHANGED = "notifications:read-changed";

function readChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_READ_CHANGED));
}

export async function markAsRead(id: string): Promise<void> {
  await http.patch(`/notifications/${id}/read`);
  readChanged();
}

/** Back to pending, as a reminder. */
export async function markAsUnread(id: string): Promise<void> {
  await http.patch(`/notifications/${id}/unread`);
  readChanged();
}

/** On a custom domain only its workspaces' ones: the other helpdesks' stay unread. */
export async function markAllAsRead(workspaces?: string[] | null): Promise<void> {
  await http.patch("/notifications/read-all", undefined, { params: scopeParams(workspaces) });
  readChanged();
}

export async function getPreferences(): Promise<NotificationPreferences> {
  const res = await http.get<NotificationPreferences>(
    "/notifications/preferences",
  );
  return res.data;
}

export async function updatePreferences(
  prefs: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  const res = await http.put<NotificationPreferences>(
    "/notifications/preferences",
    prefs,
  );
  return res.data;
}

export async function getNoticePreferences(): Promise<NoticeSetting[]> {
  const res = await http.get<NoticeSetting[]>("/notifications/notices");
  return res.data;
}

export async function updateNoticePreference(kind: string, channel: NoticeChannel, enabled: boolean): Promise<void> {
  await http.put("/notifications/notices", { kind, channel, enabled });
}

/**
 * Someone else's choices, from their page: `base` is where the person lives for this admin,
 * `/workspaces/<slug>/members/<id>` for a workspace's or `/users/<id>` for the installation's.
 */
export interface PersonNotifications {
  preferences: NotificationPreferences;
  notices: NoticeSetting[];
}

export async function getPersonNotifications(base: string): Promise<PersonNotifications> {
  const res = await http.get<PersonNotifications>(`${base}/notifications`);
  return res.data;
}

export async function updatePersonPreferences(base: string, prefs: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
  const res = await http.put<NotificationPreferences>(`${base}/notifications/preferences`, prefs);
  return res.data;
}

export async function updatePersonNotice(base: string, kind: string, channel: NoticeChannel, enabled: boolean): Promise<void> {
  await http.put(`${base}/notifications/notices`, { kind, channel, enabled });
}
