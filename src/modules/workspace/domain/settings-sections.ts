/** The workspace settings menu: its sections, how they are grouped and who sees each one. */
import type { WorkspaceFeature } from "./workspace-features";
import type { TranslationKey } from "@modules/app/i18n/translations";
import { MenuSection, MenuSearchResult, MenuView, SettingsField, resolveMenuView, searchMenu } from "@modules/settings/domain/settings-menu";

export type { SettingsField };
export type SettingsSectionId =
  | "general"
  | "email"
  | "email-templates"
  | "ticket-view"
  | "ticket-references"
  | "ticket-statuses"
  | "closed-tickets"
  | "sla"
  | "portal"
  | "branding"
  | "custom-domain"
  | "api-keys"
  | "webhooks"
  | "matrix"
  | "analytics"
  | "ai-usage"
  | "audit-retention"
  | "data-migration"
  | "delete";

export type SettingsGroupId = "workspace" | "channels" | "tickets" | "portal" | "integrations" | "data" | "danger";

/** What decides which sections someone sees: the same checks the page always made. */
export interface SettingsAccess {
  isSystemAdmin: boolean;
  isOwner: boolean;
  canManageSettings: boolean;
  canManageAnalytics: boolean;
}

export interface SettingsSection {
  id: SettingsSectionId;
  group: SettingsGroupId;
  title: TranslationKey;
  /** Words people may search for that neither the title nor the fields say, in any language. */
  keywords: string[];
  visible: (access: SettingsAccess) => boolean;
  /** What the section is about, when a workspace may not have it: its entry is marked and its page says so. */
  feature?: WorkspaceFeature;
  /** Holds tables or lists that use the page's whole width (see MenuSection.fullWidth). */
  fullWidth?: boolean;
}

const settings = (a: SettingsAccess) => a.canManageSettings;

/** In menu order. */
export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: "general", group: "workspace", title: "workspaceSettings.general", keywords: ["name", "nombre", "description", "descripción", "slug", "members", "miembros", "language", "idioma", "translation", "traducción"], visible: (a) => a.isSystemAdmin || a.isOwner || a.canManageSettings || a.canManageAnalytics },
  // One entry for receiving and replying, under Channels: incoming mailboxes and the outgoing sender of tickets without one
  { id: "email", fullWidth: true, group: "channels", title: "emailAddresses.title", keywords: ["channels", "canales", "channel", "canal", "imap", "inbox", "entrada", "buzón", "buzones", "mailbox", "mailboxes", "smtp", "sender", "remitente", "salida", "outgoing", "address", "dirección", "email", "correo", "inbound", "outbound", "customer emails", "correos al cliente", "read from", "leer desde"], visible: settings },
  { id: "email-templates", feature: "email-templates", fullWidth: true, group: "channels", title: "emailTemplates.title", keywords: ["template", "templates", "plantilla", "plantillas", "wording", "texto", "textos", "subject", "asunto", "footer", "pie", "signature", "firma", "confirmation", "confirmación", "survey", "encuesta", "variables"], visible: settings },
  { id: "ticket-view", group: "tickets", title: "ticketOpenMode.workspaceSection", keywords: ["ticket", "tickets", "open", "abrir", "panel", "popup", "modal", "ventana", "full page", "página completa", "pantalla completa", "maximize", "maximizar", "view", "vista"], visible: settings },
  { id: "ticket-references", group: "tickets", title: "ticketReference.title", keywords: ["reference", "referencia", "prefix", "prefijo", "number", "número"], visible: settings },
  { id: "ticket-statuses", fullWidth: true, group: "tickets", title: "ticketStatuses.title", keywords: ["status", "statuses", "estado", "estados", "workflow", "flujo", "default", "por defecto"], visible: settings },
  { id: "closed-tickets", group: "tickets", title: "ticketClosed.windowTitle", keywords: ["closed", "cerrado", "cerrados", "reopen", "reabrir", "resolved", "resuelto", "follow-up", "seguimiento", "days", "días"], visible: settings },
  { id: "sla", feature: "sla", group: "tickets", title: "workspaceSettings.sla", keywords: ["sla", "response", "respuesta", "resolution", "resolución"], visible: settings },
  { id: "portal", group: "portal", title: "portalAccess.title", keywords: ["portal", "customers", "clientes", "knowledge base", "base de conocimiento", "kb", "widget"], visible: settings },
  { id: "branding", group: "portal", title: "settingsNav.branding", keywords: ["brand", "marca", "logo", "palette", "paleta", "color", "avatar", "avatars", "avatares", "initials", "iniciales", "blobs"], visible: settings },
  { id: "custom-domain", feature: "custom-domain", group: "portal", title: "customDomain.title", keywords: ["domain", "dominio", "dns", "cname"], visible: settings },
  { id: "api-keys", feature: "api", fullWidth: true, group: "integrations", title: "apiKeys.title", keywords: ["api", "key", "clave", "token"], visible: settings },
  { id: "webhooks", feature: "webhooks", fullWidth: true, group: "integrations", title: "webhooks.title", keywords: ["webhook", "events", "eventos"], visible: settings },
  { id: "matrix", fullWidth: true, group: "integrations", title: "matrix.title", keywords: ["matrix", "element", "chat", "bot", "room", "sala", "notices", "avisos", "notifications", "notificaciones"], visible: settings },
  { id: "analytics", group: "integrations", title: "workspaceAnalytics.title", keywords: ["matomo", "analytics", "analítica", "tracking"], visible: (a) => a.canManageAnalytics },
  { id: "ai-usage", feature: "ai", fullWidth: true, group: "data", title: "aiUsage.title", keywords: ["ai", "ia", "usage", "consumo", "tokens", "improve", "mejorar", "translate", "traducir"], visible: settings },
  { id: "audit-retention", group: "data", title: "auditRetention.title", keywords: ["audit", "auditoría", "retention", "retención", "log", "registro"], visible: settings },
  { id: "data-migration", group: "data", title: "workspaceSettings.dataMigration", keywords: ["export", "exportar", "import", "importar", "migration", "migración", "backup"], visible: settings },
  { id: "delete", group: "danger", title: "settingsNav.delete", keywords: ["delete", "eliminar", "borrar", "danger", "peligro"], visible: (a) => a.isSystemAdmin || a.isOwner },
];

/** The sections someone may see, in menu order, with what each holds for the search. */
export function visibleSettingsSections(access: SettingsAccess): MenuSection<SettingsSectionId>[] {
  return SETTINGS_SECTIONS.filter((s) => s.visible(access)).map(({ id, group, title, keywords, fullWidth }) => ({ id, group, title, keywords, fullWidth, fields: SETTINGS_FIELDS[id] }));
}

export type SettingsView = MenuView<SettingsSectionId>;

/** What the settings page shows for a URL; see resolveMenuView. */
export function resolveSettingsView(requested: string | undefined, access: SettingsAccess, wide: boolean): SettingsView {
  const moved = movedSettingsSection(requested);
  return resolveMenuView(moved?.to ?? requested, visibleSettingsSections(access), wide);
}

/**
 * Where a section that no longer exists went, for old links and bookmarks: the language had its
 * own page under Email until 1.41, it is in General now. The older mailbox, sender and "email
 * addresses" pages have no redirect: the email settings live at /settings/email.
 */
export function movedSettingsSection(requested: string | undefined): { to: SettingsSectionId } | null {
  switch (requested) {
    case "email-language": return { to: "general" };
    default: return null;
  }
}

/**
 * What each section holds, for the search: other sections are not loaded while one is open, so
 * their fields cannot be read from the page and are listed here.
 */
export const SETTINGS_FIELDS: Record<SettingsSectionId, SettingsField[]> = {
  general: [
    { id: "workspace-name", label: "workspaces.name" },
    { id: "workspace-description", label: "workspaces.description" },
    { id: "workspace-slug", label: "workspaceSettings.slug" },
    { id: "workspace-members", label: "sidebar.members" },
    { id: "workspace-language", label: "workspaceEmailLanguage.label" },
    { id: "apply-language-to-members", label: "workspaceEmailLanguage.apply" },
  ],
  email: [
    { id: "connect-mailbox", label: "emailAddresses.add" },
    { id: "mailbox-address", label: "mailbox.address", at: "connect-mailbox" },
    { id: "imap-server", label: "mailbox.imapHost", at: "connect-mailbox" },
    { id: "imap-port", label: "settingsSearch.imapPort", at: "connect-mailbox" },
    { id: "imap-user", label: "settingsSearch.imapUser", at: "connect-mailbox" },
    { id: "mailbox-password", label: "settingsSearch.mailboxPassword", at: "connect-mailbox" },
    { id: "imap-encryption", label: "mailbox.encryption", at: "connect-mailbox" },
    { id: "imap-folder", label: "mailbox.folder", at: "connect-mailbox" },
    { id: "check-every", label: "emailAddresses.checkEvery", at: "connect-mailbox" },
    { id: "after-processing", label: "mailbox.postProcess", at: "connect-mailbox" },
    { id: "destination-folder", label: "mailbox.postProcessFolder", at: "connect-mailbox" },
    { id: "test-connection", label: "mailbox.testConnection", at: "connect-mailbox" },
    { id: "which-emails-become-tickets", label: "emailAddresses.ticketsSection", at: "connect-mailbox" },
    { id: "mailbox-aliases", label: "mailbox.aliasInput", at: "connect-mailbox" },
    { id: "read-emails-from", label: "emailAddresses.readFrom.label", at: "connect-mailbox" },
    { id: "start-paused", label: "emailAddresses.startPaused", at: "connect-mailbox" },
    { id: "send-to-customers", label: "emailAddresses.outbound.switch", at: "connect-mailbox" },
    { id: "customer-emails", label: "emailAddresses.triggers.title", at: "connect-mailbox" },
    { id: "reply-sender-mode", label: "emailAddresses.reply.question", at: "connect-mailbox" },
    { id: "reply-from-alias", label: "emailAddresses.reply.fromAlias", at: "connect-mailbox" },
    { id: "mailbox-name-shown", label: "emailAddresses.reply.fromName", at: "connect-mailbox" },
    { id: "same-account-as-receiving", label: "emailAddresses.reply.sameAccount", at: "connect-mailbox" },
    { id: "mailbox-smtp-server", label: "emailAddresses.reply.smtpHost", at: "connect-mailbox" },
    { id: "mailbox-smtp-user", label: "emailAddresses.reply.smtpUser", at: "connect-mailbox" },
    { id: "mailbox-smtp-password", label: "emailAddresses.reply.smtpPass", at: "connect-mailbox" },
    { id: "sent-copy", label: "emailAddresses.sentCopy.label", at: "connect-mailbox" },
    { id: "test-sending", label: "emailAddresses.reply.test", at: "connect-mailbox" },
    { id: "mailboxes", label: "settingsSearch.mailboxes" },
    { id: "pause-mailbox", label: "emailAddresses.pauseReading", at: "mailboxes" },
    { id: "poll-now", label: "mailbox.pollNow", at: "mailboxes" },
    { id: "import-all-emails", label: "mailbox.import", at: "mailboxes" },
    { id: "disconnect-mailbox", label: "emailAddresses.delete.title", at: "mailboxes" },
    { id: "workspace-sender", label: "emailAddresses.default.label" },
    { id: "sender-source", label: "emailAddresses.default.source", at: "workspace-sender" },
    { id: "sender-from-name", label: "emailSender.fromName", at: "workspace-sender" },
    { id: "sender-from-address", label: "emailSender.fromEmail", at: "workspace-sender" },
    { id: "sender-smtp", label: "settingsSearch.senderSmtp", at: "workspace-sender" },
    { id: "stop-sender-server", label: "emailAddresses.default.stopTitle", at: "workspace-sender" },
  ],
  "email-templates": [
    { id: "email-template-list", label: "emailTemplates.customers.title" },
    { id: "email-footer", label: "emailTemplates.footer.title" },
    { id: "email-template-addresses", label: "emailTemplates.addresses.title" },
  ],
  "ticket-view": [
    { id: "ticket-open-mode", label: "ticketOpenMode.title" },
  ],
  "ticket-references": [
    { id: "ticket-reference-format", label: "ticketReference.format" },
    { id: "ticket-prefix", label: "ticketReference.prefix" },
    { id: "ticket-reference-organization", label: "ticketReference.includeOrganization" },
    { id: "convert-ticket-references", label: "ticketReference.convertTitle" },
  ],
  "ticket-statuses": [
    { id: "new-ticket-status", label: "ticketStatuses.new" },
    { id: "ticket-status-list", label: "ticketStatuses.title" },
    { id: "default-ticket-status", label: "ticketStatuses.makeDefault", at: "ticket-status-list" },
    { id: "deactivate-ticket-status", label: "ticketStatuses.deactivateTitle", at: "ticket-status-list" },
    { id: "ticket-status-color", label: "settingsSearch.statusColor", at: "ticket-status-list" },
    { id: "ticket-status-behaviour", label: "ticketStatuses.behaviourQuestion", at: "ticket-status-list" },
  ],
  "closed-tickets": [
    { id: "reopen-window", label: "ticketClosed.windowLabel" },
  ],
  sla: [
    { id: "sla-targets", label: "settingsSearch.slaTargets" },
    { id: "sla-first-response", label: "workspaceSettings.slaFirstResponse" },
    { id: "sla-resolution", label: "workspaceSettings.slaResolution" },
    { id: "remove-sla", label: "workspaceSettings.slaRemove" },
  ],
  portal: [
    { id: "portal-open", label: "portalAccess.portal" },
    { id: "portal-public-kb", label: "portalAccess.kb" },
  ],
  branding: [
    { id: "palette", label: "workspaceSettings.palette" },
    { id: "avatars", label: "avatarStyle.title" },
    { id: "branding-app-name", label: "branding.appName" },
    { id: "branding-subtitle", label: "branding.subtitle" },
    { id: "branding-logo", label: "branding.logo" },
    { id: "branding-icon", label: "branding.icon" },
  ],
  "custom-domain": [
    { id: "custom-domain-address", label: "customDomain.label" },
    { id: "custom-domain-verify", label: "customDomain.verify" },
    { id: "custom-domain-dns-records", label: "customDomain.dnsRecord" },
    { id: "custom-domain-routing", label: "customDomain.routing" },
    { id: "custom-domain-check", label: "customDomain.checkNow" },
  ],
  "api-keys": [
    { id: "api-key-create", label: "apiKeys.create" },
    { id: "api-key-scopes", label: "apiKeys.scopesLabel", at: "api-key-create" },
    { id: "api-key-expiration", label: "apiKeys.expirationLabel", at: "api-key-create" },
    { id: "api-key-sso", label: "apiKeys.scopeAuthExchange", at: "api-key-create" },
    { id: "api-key-list", label: "apiKeys.revokeTitle" },
  ],
  webhooks: [
    { id: "webhook-add", label: "webhooks.add" },
    { id: "webhook-url", label: "webhooks.url", at: "webhook-add" },
    { id: "webhook-events", label: "webhooks.selectEvents", at: "webhook-add" },
    { id: "webhook-list", label: "settingsSearch.webhookDisable" },
  ],
  matrix: [
    { id: "matrix-rooms", label: "matrix.rooms" },
    { id: "matrix-add-room", label: "matrix.addRoom", at: "matrix-rooms" },
    { id: "matrix-room", label: "matrix.roomField", at: "matrix-rooms" },
    { id: "matrix-events", label: "matrix.events", at: "matrix-rooms" },
    { id: "matrix-include-text", label: "matrix.includeText", at: "matrix-rooms" },
    { id: "matrix-include-files", label: "matrix.includeFiles", at: "matrix-rooms" },
    { id: "matrix-room-scope", label: "matrix.scopeField", at: "matrix-rooms" },
    { id: "matrix-test", label: "matrix.test", at: "matrix-rooms" },
    { id: "matrix-bot", label: "matrix.ownBot" },
  ],
  analytics: [
    { id: "analytics-provider", label: "workspaceAnalytics.provider" },
    { id: "analytics-server-url", label: "workspaceAnalytics.serverUrl" },
    { id: "analytics-site-id", label: "workspaceAnalytics.siteId" },
    { id: "analytics-cookies", label: "workspaceAnalytics.useCookies" },
    { id: "analytics-track-events", label: "workspaceAnalytics.trackEvents" },
    { id: "analytics-share", label: "workspaceAnalytics.share" },
  ],
  "ai-usage": [{ id: "workspace-ai-usage", label: "aiUsage.title" }],
  "audit-retention": [
    { id: "audit-retention-days", label: "settingsSearch.retentionDays" },
    { id: "audit-retention-forever", label: "settingsSearch.keepForever", at: "audit-retention-days" },
  ],
  "data-migration": [
    { id: "export-data", label: "workspaceSettings.export" },
    { id: "export-link", label: "workspaceSettings.exportUrl", at: "export-data" },
    { id: "export-include-credentials", label: "workspaceExport.includeCredentials", at: "export-data" },
    { id: "import-file", label: "workspaceSettings.import" },
    { id: "import-complete-existing", label: "workspaceImport.completeExisting", at: "import-file" },
    { id: "import-link", label: "workspaceSettings.importUrl" },
  ],
  delete: [
    { id: "delete-workspace", label: "workspaceSettings.deleteWorkspace" },
  ],
};

export type SettingsSearchResult = MenuSearchResult<SettingsSectionId>;

/** What a search finds among the sections someone may see; see searchMenu. */
export function searchSettings(
  sections: MenuSection<SettingsSectionId>[],
  query: string,
  lang: string,
  limit = 8,
): SettingsSearchResult[] {
  return searchMenu(sections, query, lang, limit);
}
