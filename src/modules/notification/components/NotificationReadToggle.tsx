import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";

interface Props {
  isRead: boolean;
  onToggle: () => void;
  /** The row's title, so a screen reader says which one it marks. */
  title: string;
}

/**
 * Marks a notification as read or unread without opening it. Unread shows the dot, which turns
 * into a tick on hover; read shows an empty ring on hover, to mark it unread again. Without a
 * mouse (a phone) both stay visible. The row must have the `group` class.
 */
export default function NotificationReadToggle({ isRead, onToggle, title }: Props) {
  const { t } = useTranslation();
  const label = t(isRead ? "notifications.markUnread" : "notifications.markRead");
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      aria-label={`${label}: ${title}`}
      title={label}
      className={clsx(
        "shrink-0 w-6 h-6 -mt-0.5 flex items-center justify-center rounded-full cursor-pointer",
        "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        // A read one only shows its ring on hover or focus, where there is a mouse
        isRead && "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100",
      )}
    >
      {isRead ? (
        <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-subtle" aria-hidden="true" />
      ) : (
        <>
          <span className="w-2 h-2 rounded-full bg-primary [@media(hover:hover)]:group-hover:hidden [@media(hover:none)]:hidden" aria-hidden="true" />
          <svg
            className="hidden [@media(hover:hover)]:group-hover:block [@media(hover:none)]:block text-primary"
            width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </>
      )}
    </button>
  );
}
