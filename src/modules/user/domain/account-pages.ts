import type { TranslationKey } from "@modules/app/i18n/translations";
import type { NavIconName } from "@modules/app/components/nav-icons";
import type { MenuSection } from "@modules/settings/domain/settings-menu";

/**
 * A page of "My account": its address is its id, in the account menu, in the user menu of the top
 * bar (the person's own pages) and in the search, with the fields the search finds on it.
 */
export interface AccountPage extends MenuSection<string> {
  title: TranslationKey;
  group: "me" | "workspaces";
  icon: NavIconName;
  /** How the user menu of the top bar names it, when not by its title. */
  menuLabel?: TranslationKey;
}

/** In menu order. */
export const ACCOUNT_PAGES: AccountPage[] = [
  {
    id: "/dashboard/settings/account",
    title: "settings.profile",
    menuLabel: "settings.account",
    group: "me",
    icon: "account",
    keywords: ["profile", "perfil", "account", "cuenta", "photo", "foto", "picture", "gravatar"],
    fields: [
      { id: "account-avatar", label: "settings.avatar" },
      { id: "account-avatar-import", label: "settingsSearch.importAvatar", at: "account-avatar" },
      { id: "account-name", label: "settings.name" },
      { id: "account-email", label: "settings.email" },
      { id: "account-workspaces", label: "settings.yourWorkspaces" },
    ],
  },
  {
    id: "/dashboard/settings/security",
    title: "settings.security",
    group: "me",
    icon: "security",
    keywords: ["security", "seguridad", "password", "contraseña"],
    fields: [{ id: "account-password", label: "settings.password" }],
  },
  {
    id: "/dashboard/settings/preferences",
    title: "settings.preferences",
    group: "me",
    icon: "preferences",
    keywords: ["preferences", "preferencias", "dark", "oscuro", "light", "claro"],
    fields: [
      { id: "account-language", label: "settings.language" },
      { id: "account-theme", label: "settings.theme" },
      { id: "account-date-format", label: "preferences.dateFormat" },
      { id: "account-timezone", label: "preferences.timezone" },
    ],
  },
  {
    id: "/dashboard/settings/tickets",
    title: "ticketOpenMode.accountPage",
    group: "me",
    icon: "tickets",
    keywords: ["ticket", "tickets", "open", "abrir", "panel", "popup", "modal", "ventana", "full page", "página completa", "pantalla completa", "maximize", "maximizar"],
    fields: [{ id: "account-ticket-open-mode", label: "ticketOpenMode.title" }],
  },
  {
    id: "/dashboard/settings/notifications",
    fullWidth: true,
    title: "notifications.preferences",
    group: "me",
    icon: "notifications",
    keywords: ["notifications", "notificaciones", "notices", "avisos", "bell", "campana"],
    fields: [
      { id: "account-notifications", label: "notifications.events" },
      { id: "account-notification-channels", label: "settingsSearch.notificationChannels", at: "account-notifications" },
      { id: "account-bell-unread", label: "notifications.bellUnreadOnly" },
    ],
  },
  {
    id: "/dashboard/deleted-workspaces",
    fullWidth: true,
    title: "workspaceDelete.listTitle",
    group: "workspaces",
    icon: "deletedWorkspaces",
    keywords: ["restore", "restaurar", "trash", "papelera"],
    fields: [],
  },
];
