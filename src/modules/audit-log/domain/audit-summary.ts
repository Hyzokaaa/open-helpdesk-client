import { formatInlineValue, isStructuredValue } from "./audit-metadata";
import { htmlToText } from "@modules/shared/domain/rich-text";
import { mailErrorText } from "@modules/workspace/domain/mail-error-text";

/**
 * Pure helpers that turn stored audit metadata into text people can read: comment HTML into a
 * plain preview, ticket field keys into translated names and reference ids into the names they
 * stood for. Older entries hold raw HTML and bare ids; newer ones carry plain text and labels.
 */

type Translate = (key: string) => string;

/** A comment's preview for the audit log, from plain text (new entries) or raw HTML (old ones). */
export function commentPreview(content: unknown, maxLength = 50): string {
  if (typeof content !== "string") return "";
  const text = htmlToText(content);
  return text.length > maxLength ? text.slice(0, maxLength).trimEnd() + "..." : text;
}

/** Whether a value looks like a ULID, which must never be shown to people as a value. */
export function isUlid(value: unknown): boolean {
  return typeof value === "string" && /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(value);
}

/** Ticket fields that point at another record, resolved through workspace data. */
export const REFERENCE_FIELDS = ["categoryId", "departmentId", "organizationId", "projectId", "tagIds"] as const;
export type ReferenceField = (typeof REFERENCE_FIELDS)[number];

/** Names by id for each kind of reference; a field left out was not loaded (no access, or no workspace). */
export type ReferenceNames = Partial<Record<ReferenceField, Map<string, string>>>;

const FIELD_KEYS: Record<string, string> = {
  name: "auditLog.field.name",
  priority: "auditLog.field.priority",
  categoryId: "auditLog.field.categoryId",
  departmentId: "auditLog.field.departmentId",
  organizationId: "auditLog.field.organizationId",
  projectId: "auditLog.field.projectId",
  tagIds: "auditLog.field.tagIds",
  provider: "auditLog.field.provider",
  serverUrl: "auditLog.field.serverUrl",
  siteId: "auditLog.field.siteId",
  useCookies: "auditLog.field.useCookies",
  trackEvents: "auditLog.field.trackEvents",
  shareWithInstallation: "auditLog.field.shareWithInstallation",
  description: "auditLog.field.description",
  newTickets: "auditLog.field.newTickets",
  slug: "auditLog.field.slug",
  color: "auditLog.field.color",
  title: "auditLog.field.title",
  icon: "auditLog.field.icon",
  status: "auditLog.field.status",
  options: "auditLog.field.options",
  required: "auditLog.field.required",
  isActive: "auditLog.field.isActive",
  emailsDisabled: "auditLog.field.emailsDisabled",
  isDefault: "auditLog.field.isDefault",
  behaviour: "auditLog.field.behaviour",
  movedTickets: "auditLog.field.movedTickets",
  movedToName: "auditLog.field.movedToName",
  events: "auditLog.field.events",
  host: "auditLog.field.host",
  role: "auditLog.field.role",
  slaPolicy: "auditLog.field.slaPolicy",
  smtpHost: "auditLog.field.smtpHost",
  smtpPort: "auditLog.field.smtpPort",
  smtpUser: "auditLog.field.smtpUser",
  smtpFrom: "auditLog.field.smtpFrom",
  encryption: "auditLog.field.encryption",
  fromName: "auditLog.field.fromName",
  sendMode: "auditLog.field.sendMode",
  smtpEncryption: "auditLog.field.smtpEncryption",
  fromEmail: "auditLog.field.fromEmail",
  mailbox: "auditLog.field.mailbox",
  workspaceSenderCopied: "auditLog.field.workspaceSenderCopied",
  selfService: "auditLog.field.selfService",
  upgradeEnabled: "auditLog.field.upgradeEnabled",
  upgradeEmail: "auditLog.field.upgradeEmail",
  upgradeInApp: "auditLog.field.upgradeInApp",
  planId: "auditLog.field.planId",
  billingCycle: "auditLog.field.billingCycle",
  extraSeats: "auditLog.field.extraSeats",
  gateway: "auditLog.field.gateway",
  conditions: "auditLog.field.conditions",
  stopProcessing: "auditLog.field.stopProcessing",
  rules: "auditLog.field.rules",
  actions: "auditLog.field.actions",
  mailboxIds: "auditLog.field.mailboxIds",
  assignee: "auditLog.field.assignee",
  palette: "auditLog.field.palette",
  systemMailboxEnabled: "auditLog.field.systemMailboxEnabled",
  portalEnabled: "auditLog.field.portalEnabled",
  publicKbEnabled: "auditLog.field.publicKbEnabled",
  to: "auditLog.field.to",
  subject: "auditLog.field.subject",
  type: "auditLog.field.type",
  via: "auditLog.field.via",
  server: "auditLog.field.via",
  mailServer: "auditLog.field.mailServer",
  from: "auditLog.field.from",
  address: "auditLog.field.address",
  sent: "auditLog.field.emailSent",
  lang: "auditLog.field.lang",
  reason: "auditLog.field.reason",
  error: "auditLog.field.error",
  errorCode: "auditLog.field.errorCode",
  response: "auditLog.field.response",
  messageId: "auditLog.field.messageId",
  rejected: "auditLog.field.rejected",
  undeliverable: "auditLog.field.undeliverable",
  ticketId: "auditLog.field.ticketId",
  ticketReference: "auditLog.field.ticketReference",
  ticketName: "auditLog.field.ticketName",
  email: "auditLog.field.email",
  reporterEmail: "auditLog.field.reporterEmail",
  withOwner: "auditLog.field.withOwner",
  mailWhileSuspended: "auditLog.field.mailWhileSuspended",
  emailSent: "auditLog.field.emailSent",
  count: "auditLog.field.count",
  invitations: "auditLog.field.invitations",
  defaultLanguage: "auditLog.field.defaultLanguage",
  muted: "auditLog.field.muted",
  customerNotices: "auditLog.field.customerNotices",
  setBy: "auditLog.field.setBy",
  notice: "auditLog.field.notice",
  readFrom: "auditLog.field.readFrom",
  pausedAt: "auditLog.field.pausedAt",
  phone: "auditLog.field.phone",
  website: "auditLog.field.website",
  hours: "auditLog.field.hours",
  kind: "auditLog.field.kind",
  bot: "auditLog.field.bot",
};

/**
 * Which customer emails are off, by name: "all" reads as all of them, a list as its kinds. A mailbox
 * entry keeps the whole `{ muted }` value, a ticket entry the `muted` field alone; both read the same.
 */
export function mutedNoticesText(value: unknown, t: Translate): string {
  const muted = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>).muted : value;
  if (muted === "all") return t("auditLog.value.allCustomerEmails");
  if (!Array.isArray(muted) || muted.length === 0) return "—";
  return muted.map((kind) => codeLabel("customerNotices.kind", String(kind), t)).join(", ");
}

/** Where a ticket's customer emails were set, kept in the entry: the mailbox, the rule or the person. */
export function setByText(value: unknown, t: Translate): string {
  if (!value || typeof value !== "object") return "—";
  const { by, label } = value as Record<string, unknown>;
  const name = typeof label === "string" && label.trim() ? label.trim() : null;
  if (by === "import") return t("auditLog.value.setBy.import");
  if (by === "automatic-sender") return t("auditLog.value.setBy.automaticSender");
  if (!name) return "—";
  if (by === "mailbox" || by === "rule") return t(`auditLog.value.setBy.${by}`).replace("{label}", name);
  return name;
}

/** Opening hours kept per language code, read as "EN: … · ES: …"; none read as "—". */
export function hoursText(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "—";
  const lines = Object.entries(value as Record<string, unknown>)
    .filter(([, line]) => typeof line === "string" && line.trim())
    .map(([lang, line]) => `${lang.toUpperCase()}: ${String(line).trim()}`);
  return lines.length > 0 ? lines.join(" · ") : "—";
}

/** The translated name of a changed field; fields without a translation keep their key. */
export function fieldLabel(field: string, t: Translate): string {
  const key = FIELD_KEYS[field];
  return key ? t(key) : field;
}

function isReferenceField(field: string): field is ReferenceField {
  return (REFERENCE_FIELDS as readonly string[]).includes(field);
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
}

/** One referenced id as a name: from the loaded data, else deleted when the data was loaded, else unavailable. */
export function resolveReference(field: ReferenceField, id: string, names: ReferenceNames, t: Translate): string {
  const map = names[field];
  if (!map) return t("auditLog.value.unavailable");
  return map.get(id) ?? t("auditLog.value.deleted");
}

/**
 * A changed field's value for display. A label captured at write time wins; then priorities
 * are translated, reference ids are resolved through workspace data, and any other id-looking
 * value is hidden. Empty values read as "—".
 */
export function formatChangeValue(
  field: string,
  value: unknown,
  label: unknown,
  names: ReferenceNames,
  t: Translate,
): string {
  // A label wins, also over an empty value that stands for something (an unnamed status reads as its behaviour)
  if (typeof label === "string" && label !== "") return label;
  // Customer emails: the kinds that are off and where they were set, never the raw value
  if (field === "muted" || field === "customerNotices") return mutedNoticesText(value, t);
  if (field === "setBy") return setByText(value, t);
  // The email footer's opening hours, one line per language: "EN: Mon-Fri 9-18 · ES: L-V 9-18"
  if (field === "hours") return hoursText(value);
  if (isEmpty(value)) return "—";
  // A ticket status colour is a palette token: its name, translated (other colours are shown as stored)
  if (field === "color" && typeof value === "string") {
    const colorName = t(`ticketStatuses.colorName.${value}`);
    if (colorName && colorName !== `ticketStatuses.colorName.${value}`) return colorName;
  }
  if (typeof value === "boolean") return t(value ? "auditLog.value.yes" : "auditLog.value.no");
  // A mailbox's way of sending replies reads as the option the settings show
  if (field === "sendMode" && typeof value === "string") return codeLabel("mailbox.sending.mode", value, t);
  if (field === "priority" && typeof value === "string") {
    const translated = t(`enum.priority.${value}`);
    return translated === `enum.priority.${value}` ? value : translated;
  }
  if (isReferenceField(field)) {
    const ids = Array.isArray(value) ? value : [value];
    return ids.map((id) => resolveReference(field, String(id), names, t)).join(", ");
  }
  if (isUlid(value)) return t("auditLog.value.unavailable");
  return formatInlineValue(value);
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && [...a].map(String).sort().join("\u0000") === [...b].map(String).sort().join("\u0000");
  }
  return formatInlineValue(a ?? null) === formatInlineValue(b ?? null);
}

export interface FieldChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return isStructuredValue(value) && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * The fields a before/after pair changed, readable: translated field names and values from
 * the stored labels, the workspace data or a deleted/unavailable placeholder. A pair of plain
 * values (a single setting) yields one change with an empty field name.
 */
export function describeChanges(metadata: Record<string, unknown>, names: ReferenceNames, t: Translate): FieldChange[] {
  const { before, after } = metadata;
  if (before === undefined && after === undefined) return [];

  if (!isStructuredValue(before) && !isStructuredValue(after)) {
    if (sameValue(before, after)) return [];
    return [{ field: "", label: "", from: formatChangeValue("", before, undefined, names, t), to: formatChangeValue("", after, undefined, names, t) }];
  }

  const b = asRecord(before);
  const a = asRecord(after);
  // A ticket status the workspace started with, left without a name, reads as its behaviour
  const standardName = (field: string, value: unknown) =>
    field === "name" && isEmpty(value) && typeof metadata.behaviour === "string" ? ticketStatusName(null, metadata.behaviour, t) ?? undefined : undefined;
  const beforeLabels = asRecord(metadata.beforeLabels);
  const afterLabels = asRecord(metadata.afterLabels);
  return Object.keys(a)
    .filter((field) => !sameValue(b[field], a[field]))
    .map((field) => ({
      field,
      label: fieldLabel(field, t),
      from: formatChangeValue(field, b[field], beforeLabels[field] ?? standardName(field, b[field]), names, t),
      to: formatChangeValue(field, a[field], afterLabels[field] ?? standardName(field, a[field]), names, t),
    }));
}

/** A change on one line: "Department: — → Support", or "en → es" for a single setting. */
export function formatChange(change: FieldChange): string {
  const values = `${change.from} → ${change.to}`;
  return change.label ? `${change.label}: ${values}` : values;
}

/** Actions whose metadata `content` is a comment. */
export function isCommentAction(action: string): boolean {
  return action === "comment-created" || action === "comment-edited" || action === "portal-comment-created";
}

const EMAIL_ACTIONS = new Set(["email-sent", "email-send-failed", "email-sent-copy-failed"]);

/** Email entries whose line says why something did not work: the send itself, or its copy in Sent */
export function isEmailProblem(action: string): boolean {
  return action === "email-send-failed" || action === "email-sent-copy-failed";
}

/** Whether an entry records an email, sent or not */
export function isEmailAction(action: string): boolean {
  return EMAIL_ACTIONS.has(action);
}

/** Reasons the app itself chose not to send: the email is turned off on the ticket, or the recipient opted out */
const SKIPPED_SEND_REASONS = new Set(["customer-notice-muted", "recipient-opted-out", "recipient-domain-cannot-receive"]);

/**
 * A send left out on purpose. It is stored as a failed send (filters and webhooks keep the action),
 * but nothing went wrong, so it does not read as a failure.
 */
export function isSkippedEmailSend(action: string, metadata: Record<string, unknown> | null | undefined): boolean {
  return action === "email-send-failed" && SKIPPED_SEND_REASONS.has(String(metadata?.reason ?? ""));
}

/** The translation key of an entry's action: a send left out on purpose says it was not sent */
export function actionLabelKey(action: string, metadata: Record<string, unknown> | null | undefined): string {
  if (isSkippedEmailSend(action, metadata)) return "auditLog.action.email-not-sent";
  // A template test that did not leave says so, not "sent"
  if (action === "email-template-test-sent" && metadata?.sent === false) return "auditLog.action.email-template-test-not-sent";
  return `auditLog.action.${action}`;
}

/** Why an email or a Matrix notice was not sent, in the reader's language, naming the customer email turned off on the ticket */
export function emailReasonText(metadata: Record<string, unknown>, t: Translate): string | null {
  if (!metadata.reason) return null;
  const reasonKey = `auditLog.reason.${String(metadata.reason)}`;
  if (t(reasonKey) === reasonKey) return null;
  const notice = typeof metadata.notice === "string" ? codeLabel("customerNotices.kind", metadata.notice, t) : "—";
  return t(reasonKey).replace("{notice}", notice);
}

function emailList(value: unknown, t: Translate, shown = 2): string {
  const emails = (Array.isArray(value) ? value : [value]).filter((e): e is string => typeof e === "string" && !!e);
  if (emails.length <= shown) return emails.join(", ");
  return `${emails.slice(0, shown).join(", ")} ${t("invitations.andMore").replace("{count}", String(emails.length - shown))}`;
}

/**
 * One line for an email entry: who it was for, what it was about and, when it did not leave, why.
 * "To: a@x.com · TK-000003 Printer broken · No mail server configured"
 */
export function emailSummary(metadata: Record<string, unknown>, failed: boolean, t: Translate): string {
  const parts: string[] = [];
  const to = emailList(metadata.to, t);
  if (to) parts.push(`${t("auditLog.summary.to")}: ${to}`);

  const ticket = [metadata.ticketReference, metadata.ticketName].filter((v) => typeof v === "string" && v).join(" ");
  if (ticket) parts.push(ticket);
  else if (typeof metadata.subject === "string" && metadata.subject) parts.push(metadata.subject);

  if (failed) {
    // A customer email turned off on the ticket names which one
    const reason = emailReasonText(metadata, t);
    // The server's words in plain language when they are recognised (the copy to Sent is an IMAP error), as stored otherwise
    const protocol = metadata.reason === "sent-copy-failed" ? "imap" : "smtp";
    const error = typeof metadata.error === "string" ? mailErrorText(metadata.error, protocol, t).text.slice(0, 80) : null;
    // The plain reason, then the server's words when there are any
    const why = [reason, error].filter(Boolean).join(": ");
    if (why) parts.push(why);
  }
  return parts.join(" · ");
}

const MATRIX_NOTICE_ACTIONS = new Set(["matrix-notice-sent", "matrix-notice-not-sent"]);

/**
 * One line for a personal Matrix notice: whom it was for, what it told, of which ticket and, when it
 * did not go out, why. "To: a@x.com · New comment · TK-000003 Printer broken". Null for any other entry.
 */
export function matrixNoticeSummary(action: string, metadata: Record<string, unknown>, t: Translate): string | null {
  if (!MATRIX_NOTICE_ACTIONS.has(action)) return null;
  const to = emailList(metadata.to, t);
  const ticket = [metadata.ticketReference, metadata.ticketName].filter((v) => typeof v === "string" && v).join(" ");
  const why = [emailReasonText(metadata, t), typeof metadata.error === "string" ? metadata.error.slice(0, 80) : null].filter(Boolean).join(": ");
  return [
    to && `${t("auditLog.summary.to")}: ${to}`,
    typeof metadata.kind === "string" && codeLabel("auditLog.matrixKind", metadata.kind, t),
    ticket,
    why,
  ].filter(Boolean).join(" · ") || null;
}

/** A stored code (category, level, source, reason) in the reader's language, or as stored when untranslated */
export function codeLabel(prefix: string, code: string | null | undefined, t: (key: any) => string): string {
  if (!code) return "—";
  const key = `${prefix}.${code}`;
  const translated = t(key);
  return translated && translated !== key ? translated : code;
}

/** Fields only someone tracing a problem needs: ids and internal codes, shown folded */
export function isTechnicalField(key: string, value: unknown): boolean {
  return key === "errorCode" || key.endsWith("Id") || isUlid(value) || (Array.isArray(value) && value.length > 0 && value.every(isUlid));
}

/** Stored codes shown in the reader's language: email kind and the server that sent it */
export function metadataValueLabel(key: string, value: unknown, t: (key: any) => string): unknown {
  if (key === "order" && Array.isArray(value)) return ticketStatusOrder(value, t);
  if (key === "setBy") return setByText(value, t);
  if (key === "customerNotices") return mutedNoticesText(value, t);
  if (typeof value !== "string") return value;
  if (key === "notice") return codeLabel("customerNotices.kind", value, t);
  if (key === "type") return codeLabel("auditLog.emailType", value, t);
  if (key === "kind") return codeLabel("auditLog.matrixKind", value, t);
  if (key === "via") return codeLabel("auditLog.emailVia", value, t);
  if (key === "server") return codeLabel("auditLog.testServer", value, t);
  if (key === "priority" || key === "status" || key === "role") return codeLabel(`enum.${key}`, value, t);
  // A ticket status's behaviour reads as the status of that name the reader knows
  if (key === "behaviour") return codeLabel("enum.status", value, t);
  return value;
}

/**
 * The name of a ticket status in an entry about the workspace's statuses. One the workspace started
 * with and nobody renamed has none stored: it reads as its behaviour, in the reader's language.
 */
export function ticketStatusName(name: unknown, behaviour: unknown, t: (key: any) => string): string | null {
  if (typeof name === "string" && name) return name;
  return typeof behaviour === "string" && behaviour ? codeLabel("enum.status", behaviour, t) : null;
}

/** The order of the ticket statuses in a reorder entry, by name: "Open, Assigned, Done". */
export function ticketStatusOrder(order: unknown, t: (key: any) => string): string {
  if (!Array.isArray(order)) return "";
  return order
    .map((item) => (item && typeof item === "object" ? ticketStatusName((item as Record<string, unknown>).name, (item as Record<string, unknown>).behaviour, t) : null))
    .filter((name): name is string => !!name)
    .join(", ");
}

const EMAIL_TEMPLATE_ACTIONS = new Set(["email-template-updated", "email-template-reset", "email-template-test-sent", "mailbox-own-templates-changed"]);

/**
 * One line for an entry about the customer email templates: which email, of which address, in which
 * languages, and whether an address's own texts were turned on or off.
 * "Ticket confirmation — abuse@acme.com — EN, ES" · "abuse@acme.com — Turned off"
 */
export function emailTemplateSummary(action: string, metadata: Record<string, unknown>, t: Translate): string | null {
  if (!EMAIL_TEMPLATE_ACTIONS.has(action)) return null;
  const parts: string[] = [];
  if (typeof metadata.kind === "string") parts.push(codeLabel("emailTemplates.kind", metadata.kind, t));
  if (typeof metadata.address === "string" && metadata.address) parts.push(metadata.address);
  const langs = Array.isArray(metadata.changes)
    ? metadata.changes.map((c) => (c && typeof c === "object" ? (c as Record<string, unknown>).lang : null))
    : [metadata.lang];
  const codes = [...new Set(langs.filter((l): l is string => typeof l === "string" && !!l).map((l) => l.toUpperCase()))];
  if (codes.length > 0) parts.push(codes.join(", "));
  if (typeof metadata.enabled === "boolean") parts.push(t(metadata.enabled ? "auditLog.value.turnedOn" : "auditLog.value.turnedOff"));
  if (action === "email-template-test-sent") {
    const to = emailList(metadata.to, t);
    if (to) parts.push(`${t("auditLog.summary.to")}: ${to}`);
    // Whose server it went through and as whom, then why it did not leave
    if (typeof metadata.server === "string") parts.push(codeLabel("auditLog.testServer", metadata.server, t));
    if (typeof metadata.from === "string" && metadata.from) parts.push(`${t("auditLog.summary.from")}: ${metadata.from}`);
    if (metadata.sent === false) {
      const reason = emailReasonText(metadata, t);
      const error = typeof metadata.error === "string" ? mailErrorText(metadata.error, "smtp", t).text.slice(0, 80) : null;
      const why = [reason, error].filter(Boolean).join(": ");
      if (why) parts.push(why);
    }
  }
  return parts.length > 0 ? parts.join(" — ") : null;
}

/**
 * The line of a ticket reference conversion: how many tickets and the format they took.
 * "10 tickets → Sequential · TK"; null for any other entry.
 */
export function ticketReferencesConvertedSummary(action: string, metadata: Record<string, unknown>, t: Translate): string | null {
  if (action !== "workspace-ticket-references-converted" || typeof metadata.converted !== "number") return null;
  const style = typeof metadata.style === "string" ? codeLabel("ticketReference", metadata.style, t) : null;
  const format = [style, typeof metadata.prefix === "string" ? metadata.prefix : null].filter(Boolean).join(" · ");
  const count = t("auditLog.summary.ticketsConverted").replace("{count}", String(metadata.converted));
  return format ? `${count} → ${format}` : count;
}
