import type { TranslationKey } from "@modules/app/i18n/translations";
import { MenuSection } from "@modules/settings/domain/settings-menu";

/** The system settings menu, for system admins: section ids are part of the URL (`/admin/settings/:section`). */
export type SystemSettingsSectionId = "language" | "branding" | "tickets" | "workspace-creation" | "email-sending" | "matrix" | "ai" | "audit-retention" | "deleted-items" | "safety";

export type SystemSettingsGroupId = "general" | "workspaces" | "email" | "integrations" | "data";

export const SYSTEM_SETTINGS_GROUPS: SystemSettingsGroupId[] = ["general", "workspaces", "email", "integrations", "data"];

/** In menu order. Every system admin sees them all. */
/** Each section names its title, which the page shows and the search looks through. */
export type SystemSettingsSection = MenuSection<SystemSettingsSectionId> & { title: TranslationKey };

export const SYSTEM_SETTINGS_SECTIONS: SystemSettingsSection[] = [
  {
    id: "language",
    title: "systemLanguage.title",
    group: "general",
    keywords: ["language", "idioma", "english", "british", "inglés", "español", "spanish", "default", "defecto"],
    fields: [
      { id: "system-default-language", label: "systemLanguage.label" },
      { id: "system-language-browser", label: "systemLanguage.browser", at: "system-default-language" },
    ],
  },
  {
    id: "branding",
    title: "adminBranding.title",
    group: "general",
    keywords: ["brand", "branding", "marca", "logo", "icon", "icono", "favicon", "name", "nombre", "avatar", "avatars", "avatares", "initials", "iniciales", "blobs"],
    fields: [
      { id: "system-app-name", label: "branding.appName" },
      { id: "system-app-subtitle", label: "branding.subtitle" },
      { id: "system-logo", label: "branding.logo" },
      { id: "system-icon", label: "branding.icon" },
      { id: "system-avatars", label: "avatarStyle.title" },
    ],
  },
  {
    id: "tickets",
    title: "adminSettings.tickets",
    group: "general",
    keywords: ["ticket", "tickets", "open", "abrir", "panel", "popup", "modal", "ventana", "full page", "página completa", "pantalla completa", "maximize", "maximizar"],
    fields: [
      { id: "system-ticket-open-mode", label: "ticketOpenMode.title" },
    ],
  },
  {
    id: "workspace-creation",
    title: "adminSettings.workspaceCreation",
    group: "workspaces",
    keywords: ["workspace", "espacio", "create", "crear", "self-service", "signup", "registro"],
    fields: [
      { id: "workspace-creation", label: "settingsSearch.whoCreatesWorkspaces" },
      { id: "workspace-creation-admins-only", label: "adminSettings.workspaceCreationAdminsOnly", at: "workspace-creation" },
      { id: "workspace-creation-any-user", label: "adminSettings.workspaceCreationAnyone", at: "workspace-creation" },
    ],
  },
  {
    id: "safety",
    title: "safety.title",
    group: "workspaces",
    keywords: ["safety", "seguridad", "abuse", "abuso", "suspend", "suspender", "suspension", "suspensión", "spam", "phishing", "alert", "alerta", "limit", "límite", "threshold", "umbral"],
    fields: [
      { id: "system-mail-while-suspended", label: "safety.mailWhileSuspended" },
      { id: "system-abuse-alerts", label: "safety.alerts.enabled" },
      { id: "system-abuse-alert-limits", label: "safety.alerts.limits" },
    ],
  },
  {
    id: "email-sending",
    title: "adminSettings.emailSending",
    group: "email",
    keywords: ["smtp", "sender", "remitente", "outgoing", "salida", "email", "correo", "notifications", "notificaciones", "mx", "domain", "dominio", "recipient", "destinatario"],
    fields: [
      { id: "system-email-sender", label: "emailSender.configure" },
      { id: "system-smtp-host", label: "emailSender.smtpHost", at: "system-email-sender" },
      { id: "system-smtp-port", label: "settingsSearch.smtpPort", at: "system-email-sender" },
      { id: "system-smtp-user", label: "settingsSearch.smtpUser", at: "system-email-sender" },
      { id: "system-smtp-password", label: "settingsSearch.smtpPassword", at: "system-email-sender" },
      { id: "system-smtp-from", label: "emailSender.fromEmail", at: "system-email-sender" },
      { id: "system-smtp-encryption", label: "mailbox.encryption", at: "system-email-sender" },
      { id: "system-smtp-test", label: "emailSender.test", at: "system-email-sender" },
      { id: "system-email-delivery", label: "emailDelivery.checkRecipientDomain" },
    ],
  },
  {
    id: "matrix",
    title: "adminSettings.matrix",
    group: "integrations",
    keywords: ["matrix", "element", "chat", "bot", "notices", "avisos", "notifications", "notificaciones"],
    fields: [
      { id: "system-matrix-bot", label: "matrix.installationBot" },
      { id: "system-matrix-server", label: "matrix.homeserverUrl", at: "system-matrix-bot" },
      { id: "system-matrix-bot-id", label: "matrix.userId", at: "system-matrix-bot" },
      { id: "system-matrix-access-token", label: "matrix.accessToken", at: "system-matrix-bot" },
    ],
  },
  {
    id: "ai",
    title: "adminSettings.ai",
    group: "integrations",
    keywords: ["ai", "ia", "claude", "anthropic", "openai", "gpt", "gemini", "groq", "mistral", "openrouter", "ollama", "llm", "model", "modelo", "translate", "traducir", "improve", "mejorar", "api key", "clave"],
    fields: [
      { id: "system-ai", label: "settingsSearch.aiProvider" },
      { id: "system-ai-provider", label: "systemAi.provider", at: "system-ai" },
      { id: "system-ai-base-url", label: "systemAi.baseUrl", at: "system-ai" },
      { id: "system-ai-model", label: "systemAi.model", at: "system-ai" },
      { id: "system-ai-key", label: "systemAi.apiKey", at: "system-ai" },
      { id: "system-ai-test", label: "systemAi.test", at: "system-ai" },
      { id: "system-ai-price", label: "systemAi.price.title", at: "system-ai" },
      { id: "system-ai-price-refresh", label: "systemAi.prices.autoRefresh", at: "system-ai" },
    ],
  },
  {
    id: "audit-retention",
    title: "auditRetention.title",
    group: "data",
    keywords: ["audit", "auditoría", "retention", "retención", "log", "registro"],
    fields: [
      { id: "system-audit-retention-enabled", label: "auditRetention.enabled" },
      { id: "system-audit-retention-days", label: "settingsSearch.retentionDays" },
      { id: "system-audit-retention-forever", label: "settingsSearch.keepForever", at: "system-audit-retention-days" },
    ],
  },
  {
    id: "deleted-items",
    title: "deletedItems.settingsTitle",
    group: "data",
    keywords: ["deleted", "eliminados", "trash", "papelera", "purge", "purgar", "retention", "retención", "restore", "restaurar"],
    fields: [{ id: "system-deleted-items-retention", label: "deletedItems.retention" }],
  },
];
