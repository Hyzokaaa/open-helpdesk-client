import type { TranslationKey } from "@modules/app/i18n/translations";
import { P } from "@modules/workspace/domain/permissions";
import { workspacePath } from "@modules/workspace/domain/workspace-path";

/** Where an audit entry's subject is, and the permission needed to go there (none: anyone who reads the log). */
interface Target {
  page: string;
  permission?: string;
}

/** Things kept in a workspace: their page inside it, by entity type. */
const IN_WORKSPACE: Record<string, (id: string) => Target> = {
  ticket: (id) => ({ page: `tickets/${id}` }),
  user: (id) => ({ page: `members/${id}`, permission: P.WORKSPACE_MEMBERS_VIEW }),
  // Kept sometimes by member id and sometimes by user id: the list, which always finds them
  "workspace-member": () => ({ page: "members", permission: P.WORKSPACE_MEMBERS_VIEW }),
  invitation: () => ({ page: "invitations", permission: P.WORKSPACE_INVITATIONS_MANAGE }),
  department: () => ({ page: "departments", permission: P.DEPARTMENT_VIEW }),
  team: () => ({ page: "teams", permission: P.TEAM_VIEW }),
  organization: () => ({ page: "organizations", permission: P.ORGANIZATION_VIEW }),
  project: () => ({ page: "projects", permission: P.PROJECT_VIEW }),
  tag: () => ({ page: "tags", permission: P.TAG_VIEW }),
  "ticket-category": () => ({ page: "categories", permission: P.CATEGORY_VIEW }),
  "custom-field": () => ({ page: "custom-fields", permission: P.CUSTOM_FIELD_MANAGE }),
  "canned-response": () => ({ page: "canned-responses", permission: P.CANNED_RESPONSE_VIEW }),
  "kb-category": () => ({ page: "knowledge-base", permission: P.KB_ARTICLE_VIEW }),
  "kb-article": () => ({ page: "knowledge-base", permission: P.KB_ARTICLE_VIEW }),
  "email-rule": () => ({ page: "email-rules", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  workspace: () => ({ page: "settings/general", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  mailbox: () => ({ page: "settings/email", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  "email-sender": () => ({ page: "settings/email", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  "email-template": () => ({ page: "settings/email-templates", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  "ticket-status": () => ({ page: "settings/ticket-statuses", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  "api-key": () => ({ page: "settings/api-keys", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  webhook: () => ({ page: "settings/webhooks", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  "matrix-room": () => ({ page: "settings/matrix", permission: P.WORKSPACE_SETTINGS_MANAGE }),
  "matrix-bot": () => ({ page: "settings/matrix", permission: P.WORKSPACE_SETTINGS_MANAGE }),
};

/** Things of the installation, open to system administrators only. */
const IN_ADMINISTRATION: Record<string, (id: string) => string> = {
  user: (id) => `/dashboard/admin/users/${id}`,
  "system-ai-settings": () => "/dashboard/admin/settings/ai",
  // An update of the installation: its version and what is new
  "system-update": () => "/dashboard/admin/updates",
  "ai-model-price": () => "/dashboard/admin/ai-usage",
  "system-email-settings": () => "/dashboard/admin/settings/email-sending",
  "matrix-bot": () => "/dashboard/admin/settings/matrix",
};

interface Entry {
  entityType: string;
  entityId: string;
  workspaceId: string | null;
  metadata?: Record<string, unknown> | null;
}

/** Entries about something that belongs to a ticket (an email or a Matrix notice sent for it, a rating of it): they open the ticket. */
const ABOUT_A_TICKET = new Set(["email", "matrix-notice", "csat"]);
/** Entries kept by the id of the person they are about. */
const ABOUT_A_PERSON = new Set(["user", "notification-preferences"]);

interface Context {
  /** The log being read: a workspace's, or the system one of the installation. */
  scope: "workspace" | "system";
  /** The slug of the entry's workspace, when it has one and it is known. */
  workspaceSlug: string | null;
  /** Whether the reader may open a part of the workspace; system administrators may open all. */
  can: (permission: string) => boolean;
}

/**
 * Where an audit entry's subject can be opened, or null when it has no page or the reader cannot
 * go there. Something deleted since still links: its page says it is not available.
 */
export function auditEntityLink(entry: Entry, context: Context): string | null {
  if (ABOUT_A_TICKET.has(entry.entityType)) {
    const ticketId = entry.metadata?.ticketId;
    return typeof ticketId === "string" ? auditEntityLink({ ...entry, entityType: "ticket", entityId: ticketId }, context) : null;
  }
  if (ABOUT_A_PERSON.has(entry.entityType)) return auditPersonLink(entry.entityId, context);
  if (!entry.entityId) return null;
  // In the system log, a person and installation settings open in Administration
  if (context.scope === "system" && !entry.workspaceId) {
    return IN_ADMINISTRATION[entry.entityType]?.(entry.entityId) ?? null;
  }
  const inWorkspace = IN_WORKSPACE[entry.entityType];
  if (!inWorkspace || !context.workspaceSlug) return null;
  const target = inWorkspace(entry.entityId);
  if (target.permission && !context.can(target.permission)) return null;
  return workspacePath(context.workspaceSlug, target.page);
}

/**
 * Where a person in the log (who did it, or whom it is about) can be opened: their page in
 * Administration in the system log, their member page in a workspace's; null without permission.
 */
export function auditPersonLink(userId: string | null, context: Context): string | null {
  if (!userId) return null;
  if (context.scope === "system") return IN_ADMINISTRATION.user(userId);
  if (!context.workspaceSlug || !context.can(P.WORKSPACE_MEMBERS_VIEW)) return null;
  return workspacePath(context.workspaceSlug, `members/${userId}`);
}

/** A page where the cause of a failure is fixed, and its name to show. */
interface Remedy {
  page: string;
  title: TranslationKey;
  permission?: string;
}

/**
 * Where the cause of a failure is fixed, by the reason the backend gives (`metadata.reason`): in
 * Administration for the system log, in the workspace for its own. One line per reason; a reason
 * whose fix is not a setting (a mailbox that does not exist, a person who stopped emails) has none.
 */
const REMEDIES: Record<string, { system?: Remedy; workspace?: Remedy }> = {
  // An email with no mail server to go through: the installation's, or the workspace's addresses
  "no-email-service": {
    system: { page: "/dashboard/admin/settings/email-sending", title: "adminSettings.emailSending" },
    workspace: { page: "settings/email", title: "emailAddresses.title", permission: P.WORKSPACE_SETTINGS_MANAGE },
  },
};

/** Where the failure an entry records can be fixed, or null when it has no such page or the reader cannot go there. */
export function auditRemedyLink(entry: Entry, context: Context): { to: string; title: TranslationKey } | null {
  const reason = entry.metadata?.reason;
  const remedy = typeof reason === "string" ? REMEDIES[reason] : undefined;
  if (!remedy) return null;
  if (context.scope === "system") return remedy.system ? { to: remedy.system.page, title: remedy.system.title } : null;
  const target = remedy.workspace;
  if (!target || !context.workspaceSlug) return null;
  if (target.permission && !context.can(target.permission)) return null;
  return { to: workspacePath(context.workspaceSlug, target.page), title: target.title };
}

/** Every page the log links to, as Administration paths and pages inside a workspace: a test keeps them real. */
export function auditLinkTargets(): { system: string[]; workspace: string[] } {
  const system = [
    ...Object.values(IN_ADMINISTRATION).map((to) => to("ID")),
    ...Object.values(REMEDIES).flatMap((r) => (r.system ? [r.system.page] : [])),
  ];
  const workspace = [
    ...Object.values(IN_WORKSPACE).map((to) => to("ID").page),
    ...Object.values(REMEDIES).flatMap((r) => (r.workspace ? [r.workspace.page] : [])),
  ];
  return { system, workspace };
}
