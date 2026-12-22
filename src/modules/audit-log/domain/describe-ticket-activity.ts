import { commentPreview, describeChanges, formatChange } from "./audit-summary";

/** The fields of an activity entry this module reads. */
export interface TicketActivityEntry {
  action: string;
  source?: string | null;
  metadata?: Record<string, unknown> | null;
}

type Translate = (key: string) => string;
type TranslateEnum = (prefix: string, value: string) => string;

/**
 * What a person did to a ticket, as the rest of a sentence that starts with their name:
 * "changed status Pending → In Progress", "assigned to Ana", "removed the file x.pdf".
 */
export function describeTicketActivity(
  item: TicketActivityEntry,
  t: Translate,
  tEnum?: TranslateEnum,
  /** The name a workspace status has, by id; none for one nobody named, which reads as its behaviour. */
  statusName?: (statusId: string) => string | null | undefined,
): string {
  const meta = item.metadata ?? {};
  const before = meta.before as Record<string, unknown> | undefined;
  const after = meta.after as Record<string, unknown> | undefined;
  const behaviour = (value: unknown) => (tEnum && typeof value === "string" ? tEnum("status", value) : String(value));
  // The concrete status when the entry kept it (since the workspace statuses): by its name now, or
  // the one the entry kept for a status deleted since; else its behaviour
  const named = (id: unknown) => (statusName && typeof id === "string" ? statusName(id) : null);
  const kept = (side: "before" | "after") => {
    const name = meta[`${side}StatusName`];
    return typeof name === "string" && name ? name : null;
  };
  const status = (value: unknown, side: "before" | "after") => named(meta[`${side}StatusId`]) || kept(side) || behaviour(value);
  // Why it changed when it was not somebody choosing the status: the settings or a reply moved it
  const statusReason = () => {
    if (typeof meta.reason !== "string") return "";
    const key = `auditLog.feed.statusReason.${meta.reason}`;
    const label = t(key);
    return label && label !== key ? ` · ${label}` : "";
  };

  switch (item.action) {
    case "ticket-created":
      return item.source === "email" ? `${t("auditLog.feed.created")} ${t("auditLog.feed.viaEmail")}` : t("auditLog.feed.created");

    case "portal-ticket-created":
      return `${t("auditLog.feed.created")} ${t("auditLog.feed.viaPortal")}`;

    case "portal-comment-created": {
      const preview = commentPreview(meta.content, 60);
      const label = `${t("auditLog.feed.commented")} ${t("auditLog.feed.viaPortal")}`;
      return preview ? `${label}: "${preview}"` : label;
    }

    case "attachment-uploaded":
      return meta.originalName ? `${t("auditLog.feed.attached")} ${meta.originalName}` : t("auditLog.feed.attached");

    case "attachment-deleted":
      return meta.originalName ? `${t("auditLog.feed.attachmentRemoved")} ${meta.originalName}` : t("auditLog.feed.attachmentRemoved");

    case "ticket-updated": {
      if (!before || !after) return t("auditLog.feed.updated");
      const changes = describeChanges(meta, {}, t).map(formatChange);
      if (changes.length === 0) return t("auditLog.feed.updated");
      return `${t("auditLog.feed.updated")} (${changes.join(", ")})`;
    }

    case "ticket-customer-notices-changed": {
      // Which emails are off, before and after; who set them is the person in the feed already
      const change = describeChanges(meta, {}, t).find((c) => c.field === "muted");
      return change ? `${t("auditLog.feed.customerNoticesChanged")}: ${change.from} → ${change.to}` : t("auditLog.feed.customerNoticesChanged");
    }

    case "ticket-team-notices-changed": {
      // Everything back on, or some other choice of events and ways
      const next = after as { muted?: unknown; mutedChannels?: unknown } | undefined;
      const nothingOff = (list: unknown) => list === undefined || (Array.isArray(list) && list.length === 0);
      if (Array.isArray(next?.muted) && next.muted.length === 0 && nothingOff(next.mutedChannels)) return t("auditLog.feed.teamNoticesOn");
      return t("auditLog.feed.teamNoticesChanged");
    }

    case "ticket-status-changed":
      if (before && after) {
        return `${t("auditLog.feed.statusChanged")} ${status(before.status, "before")} → ${status(after.status, "after")}${statusReason()}`;
      }
      return `${t("auditLog.feed.statusChanged")}${statusReason()}`;

    case "ticket-reopened": {
      const reason = tEnum && typeof meta.reason === "string" ? ` · ${tEnum("reopenReason", meta.reason)}` : "";
      if (before && after) return `${t("auditLog.feed.reopened")} ${status(before.status, "before")} → ${status(after.status, "after")}${reason}`;
      return `${t("auditLog.feed.reopened")}${reason}`;
    }

    case "ticket-assigned": {
      // Stored as "Name (email), Team (team)"; names read enough here, the audit log keeps the rest
      const names = (v: unknown) => String(v).split(/,\s*/).map((n) => n.replace(/\s*\([^()]*\)\s*$/, "")).join(", ");
      // Its department's setting named whoever asked for it (or a team of only them): not given to them
      const skipped = typeof meta.skippedForRequester === "string" && meta.skippedForRequester
        ? (names(meta.skippedForRequester) === names(meta.requester ?? "")
          ? t("auditLog.feed.skippedRequesterSelf").replace("{name}", names(meta.skippedForRequester))
          : t("auditLog.feed.skippedRequester").replace("{name}", names(meta.skippedForRequester)).replace("{requester}", names(meta.requester ?? "")))
        : "";
      if (skipped && !meta.added && !meta.removed) return skipped;
      if (typeof meta.added === "string" || typeof meta.removed === "string") {
        const parts = [
          ...(typeof meta.added === "string" && meta.added ? [`${t("auditLog.feed.assigneesAdded")} ${names(meta.added)}`] : []),
          ...(typeof meta.removed === "string" && meta.removed ? [`${t("auditLog.feed.assigneesRemoved")} ${names(meta.removed)}`] : []),
        ];
        if (parts.length) return `${parts.join(" · ")}${meta.reason === "department" ? ` ${t("auditLog.feed.byDepartment")}` : ""}${skipped ? ` · ${skipped}` : ""}`;
      }
      const newAssignee = after?.assignee;
      if (newAssignee) {
        // Stored as "Name (email)"; the name reads enough here, the audit log keeps both
        return `${t("auditLog.feed.assigned")} ${String(newAssignee).replace(/\s*\([^()]*@[^()]*\)\s*$/, "")}`;
      }
      return t("auditLog.feed.unassigned");
    }

    case "participant-added":
    case "participant-removed": {
      // Stored as "Name (email)"; the name reads enough here
      const who = typeof meta.target === "string" ? meta.target.replace(/\s*\([^()]*@[^()]*\)\s*$/, "").trim() : "";
      const role = meta.role === "collaborator" ? t("auditLog.feed.asCollaborator") : t("auditLog.feed.asFollower");
      // Followers added as a side effect say why: commenting, a mention or a transfer offer
      if (item.action === "participant-added" && meta.reason === "comment") return t("auditLog.feed.startedFollowing");
      const why = meta.reason === "mention" ? t("auditLog.feed.byMention") : meta.reason === "transfer-request" ? t("auditLog.feed.byTransferRequest") : "";
      return item.action === "participant-added"
        ? `${t("auditLog.feed.addedParticipant")} ${who} ${role} ${why}`.replace(/\s+/g, " ").trim()
        : `${t("auditLog.feed.removedParticipant")} ${who} ${t("auditLog.feed.fromParticipants")}`.replace(/\s+/g, " ").trim();
    }

    case "ticket-deleted":
      return t("auditLog.feed.deleted");

    case "comment-created": {
      if (item.source === "email") return `${t("auditLog.feed.commented")} ${t("auditLog.feed.viaEmail")}`;
      const preview = commentPreview(meta.content, 60);
      if (preview) return `${t("auditLog.feed.commented")}: "${preview}"`;
      return t("auditLog.feed.commented");
    }

    default: {
      const key = `auditLog.action.${item.action}`;
      const label = t(key);
      return label && label !== key ? label : item.action;
    }
  }
}
