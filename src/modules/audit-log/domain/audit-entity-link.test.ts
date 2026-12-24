import { describe, expect, it } from "vitest";
import { P } from "@modules/workspace/domain/permissions";
import { resolveAnalyticsRoute, UNKNOWN_ROUTE } from "@modules/analytics/domain/route-catalogue";
import { SYSTEM_SETTINGS_SECTIONS } from "@modules/admin/domain/system-settings-sections";
import { SETTINGS_SECTIONS } from "@modules/workspace/domain/settings-sections";
import { auditEntityLink, auditLinkTargets, auditPersonLink, auditRemedyLink } from "./audit-entity-link";

const all = () => true;
const entry = (entityType: string, entityId = "01ID", workspaceId: string | null = "ws-1") => ({ entityType, entityId, workspaceId });

describe("auditEntityLink", () => {
  it("opens a ticket, a person and a workspace's lists in that workspace", () => {
    const ctx = { scope: "workspace" as const, workspaceSlug: "acme", can: all };
    expect(auditEntityLink(entry("ticket", "T1"), ctx)).toBe("/dashboard/workspaces/acme/tickets/T1");
    expect(auditEntityLink(entry("user", "U1"), ctx)).toBe("/dashboard/workspaces/acme/members/U1");
    expect(auditEntityLink(entry("workspace-member", "M1"), ctx)).toBe("/dashboard/workspaces/acme/members");
    expect(auditEntityLink(entry("webhook"), ctx)).toBe("/dashboard/workspaces/acme/settings/webhooks");
    expect(auditEntityLink(entry("department"), ctx)).toBe("/dashboard/workspaces/acme/departments");
  });

  it("leaves as text what the reader cannot open, and what has no page", () => {
    const onlyMembers = { scope: "workspace" as const, workspaceSlug: "acme", can: (p: string) => p === P.WORKSPACE_MEMBERS_VIEW };
    expect(auditEntityLink(entry("webhook"), onlyMembers)).toBeNull();
    expect(auditEntityLink(entry("user", "U1"), onlyMembers)).toBe("/dashboard/workspaces/acme/members/U1");
    expect(auditEntityLink(entry("staged-upload"), { ...onlyMembers, can: all })).toBeNull();
    expect(auditEntityLink(entry("ticket", ""), { ...onlyMembers, can: all })).toBeNull();
  });

  it("in the system log, opens people and installation settings in Administration, and workspace things by its slug", () => {
    const ctx = { scope: "system" as const, workspaceSlug: null, can: all };
    expect(auditEntityLink(entry("user", "U1", null), ctx)).toBe("/dashboard/admin/users/U1");
    expect(auditEntityLink(entry("user", "U1"), { ...ctx, workspaceSlug: "acme" })).toBe("/dashboard/admin/users/U1");
    expect(auditEntityLink(entry("system-ai-settings", "x", null), ctx)).toBe("/dashboard/admin/settings/ai");
    expect(auditEntityLink(entry("system-update", "1.45.0", null), ctx)).toBe("/dashboard/admin/updates");
    expect(auditEntityLink(entry("system", "x", null), ctx)).toBeNull();
    expect(auditEntityLink(entry("ticket", "T1"), { ...ctx, workspaceSlug: "acme" })).toBe("/dashboard/workspaces/acme/tickets/T1");
    // A workspace entry whose workspace is gone for good: nowhere to go
    expect(auditEntityLink(entry("ticket", "T1"), ctx)).toBeNull();
  });

  it("opens the ticket of an email or a rating, and the person of their notification preferences", () => {
    const ctx = { scope: "workspace" as const, workspaceSlug: "acme", can: all };
    expect(auditEntityLink({ ...entry("email", "E1"), metadata: { ticketId: "T1" } }, ctx)).toBe("/dashboard/workspaces/acme/tickets/T1");
    expect(auditEntityLink({ ...entry("matrix-notice", "T1"), metadata: { ticketId: "T1" } }, ctx)).toBe("/dashboard/workspaces/acme/tickets/T1");
    expect(auditEntityLink({ ...entry("csat", "C1"), metadata: { ticketId: "T1" } }, ctx)).toBe("/dashboard/workspaces/acme/tickets/T1");
    expect(auditEntityLink(entry("email", "E1"), ctx)).toBeNull();
    expect(auditEntityLink(entry("notification-preferences", "U1", null), { ...ctx, scope: "system" })).toBe("/dashboard/admin/users/U1");
  });
});

describe("auditPersonLink", () => {
  it("opens who did it in Administration or among the workspace's members, when the reader may", () => {
    expect(auditPersonLink("U1", { scope: "system", workspaceSlug: null, can: all })).toBe("/dashboard/admin/users/U1");
    expect(auditPersonLink("U1", { scope: "workspace", workspaceSlug: "acme", can: all })).toBe("/dashboard/workspaces/acme/members/U1");
    expect(auditPersonLink("U1", { scope: "workspace", workspaceSlug: "acme", can: () => false })).toBeNull();
    expect(auditPersonLink(null, { scope: "system", workspaceSlug: null, can: all })).toBeNull();
  });
});

describe("auditRemedyLink", () => {
  const failed = (reason: string, workspaceId: string | null = null) => ({ entityType: "notice", entityId: "N1", workspaceId, metadata: { reason } });

  it("sends an email that had no mail server to the installation's email sending, in the system log", () => {
    expect(auditRemedyLink(failed("no-email-service"), { scope: "system", workspaceSlug: null, can: all }))
      .toEqual({ to: "/dashboard/admin/settings/email-sending", title: "adminSettings.emailSending" });
  });

  it("and to the workspace's email addresses in its own log, for those who manage its settings", () => {
    const ctx = { scope: "workspace" as const, workspaceSlug: "acme", can: all };
    expect(auditRemedyLink(failed("no-email-service", "ws-1"), ctx)?.to).toBe("/dashboard/workspaces/acme/settings/email");
    expect(auditRemedyLink(failed("no-email-service", "ws-1"), { ...ctx, can: () => false })).toBeNull();
  });

  it("has nothing to offer when the fix is not a setting", () => {
    expect(auditRemedyLink(failed("send-failed"), { scope: "system", workspaceSlug: null, can: all })).toBeNull();
    expect(auditRemedyLink({ entityType: "notice", entityId: "N1", workspaceId: null }, { scope: "system", workspaceSlug: null, can: all })).toBeNull();
  });
});

describe("every page the log links to", () => {
  const { system, workspace } = auditLinkTargets();
  const adminSections = new Set<string>(SYSTEM_SETTINGS_SECTIONS.map((s) => s.id));
  const workspaceSections = new Set<string>(SETTINGS_SECTIONS.map((s) => s.id));

  it.each(system)("exists in Administration: %s", (path) => {
    expect(resolveAnalyticsRoute(path)).not.toBe(UNKNOWN_ROUTE);
    const section = path.match(/^\/dashboard\/admin\/settings\/([^/]+)/)?.[1];
    if (section) expect(adminSections).toContain(section);
  });

  it.each(workspace)("exists in a workspace: %s", (page) => {
    expect(resolveAnalyticsRoute(`/dashboard/workspaces/acme/${page}`)).not.toBe(UNKNOWN_ROUTE);
    const section = page.match(/^settings\/([^/]+)/)?.[1];
    if (section) expect(workspaceSections).toContain(section);
  });
});
