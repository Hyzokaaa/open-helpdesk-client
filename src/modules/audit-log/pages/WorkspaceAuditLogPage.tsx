import { Link } from "react-router";
import { listEmails } from "@modules/workspace/domain/invitation-email";
import clsx from "clsx";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import { scrollToTopOf } from "@modules/app/domain/core/scroll-root";
import Button from "@modules/app/modules/ui/components/Button/Button";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import { DEFAULT_PAGE_SIZE, readPageSize, savePageSize } from "@modules/app/domain/core/pagination";
import { LOCAL_STORAGE_KEY } from "@modules/app/domain/core/local-storage";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import FilterPopover, { FilterChip, buildInitialState, getActiveFilterCount, getFilterChips, removeFilterChip, selectedValues, type FilterSection, type FilterState } from "@modules/app/modules/ui/components/FilterPopover/FilterPopover";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import useExtensions from "@modules/app/extensions/useExtensions";
import LoadError from "@modules/app/modules/ui/components/LoadError/LoadError";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import {
  AuditActor,
  AuditLogItem,
  AuditLogFilters,
  listAuditLog,
  lookupAuditActors,
} from "../services/audit-log.service";
import { formatDetailValue, formatInlineValue, isStructuredValue } from "../domain/audit-metadata";
import { actionLabelKey, commentPreview, describeChanges, emailReasonText, emailSummary, emailTemplateSummary, ticketReferencesConvertedSummary, fieldLabel, formatChange, isCommentAction, isEmailAction, isEmailProblem, isSkippedEmailSend, isTechnicalField, matrixNoticeSummary, metadataValueLabel, ticketStatusName, ticketStatusOrder, type ReferenceNames } from "../domain/audit-summary";
import LogEntryPanel from "../components/LogEntryPanel";
import { actionOptions, entityTypeLabel } from "../domain/audit-actions";
import { auditCategoryOptions } from "../domain/audit-categories";
import { listDepartments } from "@modules/department/services/department.service";
import { listProjects, listCategories } from "@modules/project/services/project.service";
import { listOrganizations } from "@modules/organization/services/organization.service";
import { listTags } from "@modules/tag/services/tag.service";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import { auditEntityLink, auditPersonLink, auditRemedyLink } from "../domain/audit-entity-link";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import { isPermissionDenied } from "@modules/app/modules/http/domain/permission-denied";
import NoPermission from "@modules/app/modules/ui/components/NoPermission/NoPermission";

/** `stacked`: where the cell goes in the stacked row below 640px, whatever the person's column order. */
const COLUMNS: (TableColumn & { stacked: string })[] = [
  { key: "action", labelKey: "auditLog.col.action", hideable: false, stacked: "order-1 flex-1 min-w-0" },
  { key: "entity", labelKey: "auditLog.col.entity", stacked: "order-4" },
  { key: "user", labelKey: "auditLog.col.user", stacked: "order-5" },
  { key: "details", labelKey: "auditLog.col.details", stacked: "order-3 basis-full min-w-0" },
  { key: "date", labelKey: "auditLog.col.date", stacked: "order-2 shrink-0" },
];
/** Names by id for the references old entries stored as bare ids; a list the user cannot read stays out. */
async function loadReferenceNames(slug: string, lang: string): Promise<ReferenceNames> {
  const silent = { silent: true };
  const toMap = (rows: { id: string; name: string }[]) => new Map(rows.map((r) => [r.id, r.name]));
  const [categories, departments, organizations, projects, tags] = await Promise.allSettled([
    listCategories(slug, undefined, { ...silent, lang }),
    listDepartments(slug, silent),
    listOrganizations(slug, silent),
    listProjects(slug, silent),
    listTags(slug, silent),
  ]);
  const names: ReferenceNames = {};
  if (categories.status === "fulfilled") names.categoryId = toMap(categories.value);
  if (departments.status === "fulfilled") names.departmentId = toMap(departments.value);
  if (organizations.status === "fulfilled") names.organizationId = toMap(organizations.value);
  if (projects.status === "fulfilled") names.projectId = toMap(projects.value);
  if (tags.status === "fulfilled") names.tagIds = toMap(tags.value);
  return names;
}

const ENTITY_TYPES = [
  "ticket",
  "workspace",
  "workspace-member",
  "user",
  "invitation",
  "transfer-request",
  "mailbox",
  "email",
  "email-sender",
  "matrix-notice",
  "email-rule",
  "organization",
  "project",
  "ticket-category",
  "ticket-status",
  "department",
  "tag",
  "canned-response",
  "custom-field",
  "webhook",
  "api-key",
  "kb-category",
  "kb-article",
  "attachment",
  "csat",
  "route",
];

/** A send left out on purpose is not a failure: grey, not red */
function actionColor(action: string, metadata: Record<string, unknown> | null): (typeof ACTION_COLORS)[string] {
  return isSkippedEmailSend(action, metadata) ? "gray" : ACTION_COLORS[action] ?? "gray";
}

const ACTION_COLORS: Record<string, "primary" | "yellow" | "green" | "red" | "gray" | "blue"> = {
  // Email: a failed send stands out from the sent ones
  "email-sent": "green",
  "email-send-failed": "red",
  "email-sent-copy-failed": "yellow",
  "matrix-notice-sent": "green",
  "matrix-notice-not-sent": "yellow",
  // Ticket
  "ticket-created": "green",
  "ticket-updated": "blue",
  "ticket-status-changed": "yellow",
  "ticket-reopened": "yellow",
  "ticket-assigned": "blue",
  "ticket-picked-up": "green",
  "ticket-transferred": "yellow",
  "ticket-deleted": "red",
  "ticket-customer-notices-changed": "blue",
  "ticket-team-notices-changed": "blue",
  // Transfer
  "transfer-request-created": "green",
  "transfer-request-accepted": "green",
  "transfer-request-rejected": "red",
  "transfer-request-cancelled": "red",
  "transfer-request-expired": "red",
  // Comment
  "comment-created": "primary",
  // Workspace
  "workspace-created": "green",
  "workspace-updated": "blue",
  "workspace-deleted": "red",
  "workspace-palette-updated": "blue",
  "workspace-sla-updated": "blue",
  "workspace-import-started": "green",
  "workspace-exported": "blue",
  "workspace-export-created": "blue",
  "workspace-export-link-downloaded": "blue",
  "workspace-import-completed": "green",
  "workspace-import-failed": "red",
  "workspace-analytics-updated": "blue",
  // Members
  "member-added": "green",
  "member-removed": "red",
  "member-role-changed": "yellow",
  "member-emails-changed": "yellow",
  "permission-denied": "red",
  "workspace-custom-domain-verification-failed": "red",
  "workspace-custom-domain-check-failed": "yellow",
  "workspace-custom-domain-distrusted": "red",
  "workspace-custom-domain-recovered": "green",
  "email-rule-created": "green",
  "email-rule-updated": "blue",
  "email-rule-deleted": "red",
  "email-rule-reordered": "blue",
  "organization-member-added": "green",
  "organization-member-removed": "red",
  "member-organization-changed": "yellow",
  "email-processing-failed": "red",
  "api-session-exchanged": "yellow",
  // Invitations
  "invitation-created": "green",
  "invitation-batch-created": "green",
  "invitation-cancelled": "red",
  "invitation-expired": "yellow",
  // Mailbox
  "mailbox-created": "green",
  "mailbox-create-failed": "red",
  "mailbox-updated": "blue",
  "mailbox-deleted": "red",
  "mailbox-paused": "yellow",
  "mailbox-resumed": "green",
  "mailbox-poll-triggered": "blue",
  "mailbox-import-started": "green",
  // Email
  "imap-poll-completed": "green",
  "imap-poll-failed": "red",
  "email-received": "primary",
  "email-sender-configured": "blue",
  "email-sender-deleted": "red",
  // Config
  "custom-field-created": "green",
  "custom-field-updated": "blue",
  "custom-field-deleted": "red",
  "custom-field-reordered": "blue",
  "tag-created": "green",
  "tag-deleted": "red",
  "ticket-status-created": "green",
  "ticket-status-updated": "blue",
  "ticket-statuses-reordered": "blue",
  "ticket-status-deactivated": "yellow",
  "ticket-status-activated": "green",
  "ticket-status-deleted": "red",
  "canned-response-created": "green",
  "canned-response-updated": "blue",
  "canned-response-deleted": "red",
  "webhook-created": "green",
  "webhook-updated": "blue",
  "webhook-deleted": "red",
  "api-key-created": "green",
  "api-key-deleted": "red",
  // KB
  "kb-category-created": "green",
  "kb-category-updated": "blue",
  "kb-category-deleted": "red",
  "kb-article-created": "green",
  "kb-article-updated": "blue",
  "kb-article-deleted": "red",
  // SLA
  "sla-first-response-breached": "yellow",
  "sla-resolution-breached": "yellow",
  // Portal
  "portal-ticket-created": "primary",
};

export default function WorkspaceAuditLogPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { can } = usePermissions(workspaceSlug);
  const { t, lang } = useTranslation();
  const table = useTableLayout("workspace.audit-log", COLUMNS);
  const formatDate = useFormatDate();

  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  // The server refused the log to this person (403); any other failure offers to try again
  const [denied, setDenied] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // Who acted, as the pages of the log brought them: name, and whether still a member
  const [actors, setActors] = useState<Record<string, AuditActor>>({});
  const [filters, setFilters] = useState<AuditLogFilters>(() => ({ page: 1, limit: readPageSize(LOCAL_STORAGE_KEY.PAGE_SIZE_AUDIT) }));
  const listTopRef = useRef<HTMLDivElement>(null);
  const [searchInput, setSearchInput] = useState("");
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const [referenceNames, setReferenceNames] = useState<ReferenceNames>({});
  const canViewLog = can(P.AUDIT_LOG_VIEW);

  const actorLabel = useCallback((a: AuditActor) => {
    const name = `${a.firstName} ${a.lastName}`.trim() || a.email;
    return a.isMember ? name : `${name} (${t("auditLog.formerMember")})`;
  }, [t]);

  const filterSections: FilterSection[] = useMemo(() => [
    { key: "actions", label: t("auditLog.col.action"), type: "multi", options: actionOptions("workspace", t as (k: string) => string) },
    { key: "entityTypes", label: t("auditLog.col.entity"), type: "multi", options: ENTITY_TYPES.map(e => ({ value: e, label: entityTypeLabel(e, t as (k: string) => string) })) },
    { key: "categories", label: t("auditLog.col.category"), type: "multi", options: auditCategoryOptions(t as (k: string) => string) },
    {
      key: "userIds", label: t("auditLog.col.user"), type: "lookup", options: [],
      // Who acted here, also those who left, searched on the server
      search: (q: string) => workspaceSlug
        ? lookupAuditActors(workspaceSlug, q).then((found) => found.map((a) => ({ value: a.userId, label: actorLabel(a) })))
        : Promise.resolve([]),
    },
  ], [t, workspaceSlug, actorLabel]);

  const [filterState, setFilterState] = useState<FilterState>(() => buildInitialState(filterSections));

  const handleFilterChange = (newState: FilterState) => {
    setFilterState(newState);
    const getSelected = (key: string) => selectedValues(newState, key);
    setFilters({
      ...filters,
      actions: getSelected("actions"),
      entityTypes: getSelected("entityTypes"),
      categories: getSelected("categories"),
      userIds: getSelected("userIds"),
      page: 1,
    });
  };

  const activeFilterCount = getActiveFilterCount(filterState);
  const filterChips = getFilterChips(filterSections, filterState);

  const handleEscape = useCallback((e: KeyboardEvent) => {
    if (e.key === "Escape") setSelected(null);
  }, []);

  useEffect(() => {
    if (selected) {
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [selected, handleEscape]);

  const fetchLog = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    setLoadFailed(false);
    listAuditLog(workspaceSlug, filters, { silent: true })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        if (res.actors) setActors((known) => ({ ...known, ...res.actors }));
        setDenied(false);
        setLoadFailed(false);
      })
      .catch((err) => {
        if (isPermissionDenied(err)) setDenied(true);
        else setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!workspaceSlug || !canViewLog) return;
    let cancelled = false;
    loadReferenceNames(workspaceSlug, lang).then((names) => { if (!cancelled) setReferenceNames(names); });
    return () => { cancelled = true; };
  }, [workspaceSlug, canViewLog, lang]);

  useEffect(() => {
    fetchLog();
  }, [workspaceSlug, filters]);

  /** Who acted as the page brought them, marked when no longer a member; the bare id when unknown. */
  const actorName = (userId: string, userName?: string | null) => {
    const actor = actors[userId];
    if (actor) return actorLabel(actor);
    return userName ?? userId.slice(0, 8) + "...";
  };


  if (!can(P.AUDIT_LOG_VIEW) || denied) {
    return (
      <div className="w-full">
        <h2 className="text-lg font-body-bold text-heading mb-4">{t("auditLog.title")}</h2>
        <NoPermission message={t("auditLog.noPermission")} />
      </div>
    );
  }

  return (
    <div className="w-full">
      <h2 className="text-lg font-body-bold text-heading mb-4">{t("auditLog.title")}</h2>

      {/* Search + Filters */}
      <div className="flex items-center gap-3 mb-3">
        <div className="relative flex-1 max-w-sm">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" /></svg>
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              const val = e.target.value.trim();
              clearTimeout((window as any).__auditSearchTimer);
              (window as any).__auditSearchTimer = setTimeout(() => {
                setFilters(f => ({ ...f, search: val || undefined, page: 1 }));
              }, 500);
            }}
            placeholder={t("auditLog.search")}
            className="w-full pl-8 pr-3 py-1.5 rounded-input border-input bg-surface text-sm text-body placeholder:text-muted focus:outline-none focus:border-primary-400 transition-colors"
          />
        </div>
        <div className="ml-auto">
          <FilterPopover sections={filterSections} state={filterState} onChange={handleFilterChange} />
        </div>
      </div>
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          {filterChips.map((chip) => (
            <FilterChip
              key={chip.key}
              label={chip.label}
              onRemove={() => handleFilterChange(removeFilterChip(filterState, chip))}
            />
          ))}
          <button
            onClick={() => { setFilterState(buildInitialState(filterSections)); setFilters((f) => ({ page: 1, limit: f.limit })); }}
            className="text-exs text-subtle hover:text-body cursor-pointer ml-1"
          >
            {t("filters.clearAll")}
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : loadFailed ? (
        <LoadError message={t("auditLog.loadError")} onRetry={fetchLog} />
      ) : items.length === 0 ? (
        activeFilterCount > 0 || filters.search ? (
          <EmptyState
            bordered
            variant="no-results"
            icon="auditLog"
            title={t("emptyState.auditLog.noResults")}
            description={t("emptyState.noResultsHint")}
            action={activeFilterCount > 0 && (
              <Button size="sm" color="light" onClick={() => { setFilterState(buildInitialState(filterSections)); setFilters((f) => ({ page: 1, limit: f.limit })); }}>
                {t("emptyState.clearFilters")}
              </Button>
            )}
          />
        ) : (
          <EmptyState bordered icon="auditLog" title={t("emptyState.auditLog.title")} />
        )
      ) : (
        <>
          {/* While the next page loads, the rows stay in place, dimmed */}
          <div ref={listTopRef} aria-busy={loading || undefined} className="bg-surface border border-border-card rounded-lg">
          <div className={`overflow-x-auto rounded-lg transition-opacity ${loading ? "opacity-50 pointer-events-none" : ""}`}>
            {/* Below 640px each row is stacked (action and date on top, details below, entity, user and View last):
                six columns do not fit a phone, and the cut-off ones were the details and the date */}
            {/* A fixed width from the person's layout must not stretch the stacked rows on a phone */}
            <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full block sm:table", table.tableStyle && "max-sm:!w-full", table.tableClassName)}>
              <thead className="hidden sm:table-header-group">
                <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                  {(col) => (
                    <ColumnHeader key={col.key} layout={table.headerProps(col.key)} className={col.className}>
                      {t(col.labelKey)}
                    </ColumnHeader>
                  )}
                </LayoutHeaderRow>
              </thead>
              <tbody className="block sm:table-row-group">
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-border-row flex flex-wrap items-baseline gap-x-3 gap-y-1.5 px-4 py-3 sm:table-row sm:p-0">
                    {table.columns.map((col) => (
                      <td key={col.key} className={clsx(col.stacked, "sm:px-4 sm:py-3", col.className)}>
                        {col.key === "action" && (
                          <div className="flex flex-wrap items-center gap-1">
                            <StatusBadge
                              label={t(actionLabelKey(item.action, item.metadata) as any)}
                              color={actionColor(item.action, item.metadata)}
                              size="xs"
                            />
                            <SourceBadge source={item.source} t={t} />
                          </div>
                        )}
                        {col.key === "entity" && <EntityCell label={entityTypeLabel(item.entityType, t as (k: string) => string)} to={auditEntityLink(item, { scope: "workspace", workspaceSlug: workspaceSlug ?? null, can })} />}
                        {col.key === "user" && (
                          <PersonCell
                            label={item.userId ? actorName(item.userId, item.userName) : t("auditLog.system")}
                            to={auditPersonLink(item.userId, { scope: "workspace", workspaceSlug: workspaceSlug ?? null, can })}
                          />
                        )}
                        {col.key === "details" && <MetadataSummary metadata={item.metadata} action={item.action} t={t} search={filters.search} names={referenceNames} />}
                        {col.key === "date" && (
                          <span className="text-xs text-muted">
                            {formatDate(item.createdAt)}
                          </span>
                        )}
                      </td>
                    ))}
                    <td className="order-6 ml-auto sm:ml-0 sm:px-4 sm:py-3">
                      {(() => {
                        const hasMetadataMatch = filters.search && item.metadata && JSON.stringify(item.metadata).toLowerCase().includes(filters.search.toLowerCase());
                        return (
                          <button
                            onClick={() => setSelected(item)}
                            className={`text-xs cursor-pointer ${hasMetadataMatch ? "bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded font-body-semibold" : "text-primary hover:underline"}`}
                          >
                            {t("auditLog.view")}{hasMetadataMatch ? " ●" : ""}
                          </button>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={filters.page ?? 1}
            total={total}
            limit={filters.limit ?? DEFAULT_PAGE_SIZE}
            onPageChange={(page) => { setFilters((f) => ({ ...f, page })); scrollToTopOf(listTopRef.current); }}
            onLimitChange={(limit) => { savePageSize(LOCAL_STORAGE_KEY.PAGE_SIZE_AUDIT, limit); setFilters((f) => ({ ...f, limit, page: 1 })); }}
            noun={t("pagination.entries")}
          />
          </div>
        </>
      )}

      {/* Detail panel */}
      {selected && (
        <LogEntryPanel
          entry={selected}
          actor={selected.userId ? actorName(selected.userId, selected.userName) : t("auditLog.system")}
          actionColor={actionColor(selected.action, selected.metadata)}
          entityTypeLabel={entityTypeLabel(selected.entityType, t as (k: string) => string)}
          onClose={() => setSelected(null)}
          search={filters.search}
          names={referenceNames}
          entityLink={auditEntityLink(selected, { scope: "workspace", workspaceSlug: workspaceSlug ?? null, can })}
          remedyLink={auditRemedyLink(selected, { scope: "workspace", workspaceSlug: workspaceSlug ?? null, can })}
        />
      )}
    </div>
  );
}

export function HighlightText({ text, search }: { text: string; search?: string }): ReactNode {
  if (!search || !text) return text;
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    regex.test(part) ? <mark key={i} className="bg-yellow-200/70 text-inherit rounded-sm px-0.5">{part}</mark> : part,
  );
}

export function MetadataSummary({ metadata, action, t, search, names = {} }: { metadata: Record<string, unknown> | null; action: string; t: (k: any) => string; search?: string; names?: ReferenceNames }) {
  const { auditSummary } = useExtensions();
  if (!metadata) return <span className="text-xs text-muted">—</span>;

  // Actions an extension records (the cloud's billing) read as it describes them
  const extensionLine = auditSummary?.(action, metadata, t);
  if (extensionLine) return <span className="text-xs text-muted">{search ? <HighlightText text={extensionLine} search={search} /> : extensionLine}</span>;

  // Emails read as who and what, not as the record's internal fields
  if (isEmailAction(action)) {
    const line = emailSummary(metadata, isEmailProblem(action), t) || "—";
    return <span className="text-xs text-muted">{search ? <HighlightText text={line} search={search} /> : line}</span>;
  }

  // Matrix notices, like emails; the customer email templates: which email, address and languages, not the stored texts
  const templateLine = matrixNoticeSummary(action, metadata, t) ?? emailTemplateSummary(action, metadata, t) ?? ticketReferencesConvertedSummary(action, metadata, t);
  if (templateLine) return <span className="text-xs text-muted">{search ? <HighlightText text={templateLine} search={search} /> : templateLine}</span>;

  const parts: string[] = [];

  // Primary identifier: name, title, address, email — whatever identifies the entity
  // A ticket status the workspace started with has no stored name: it reads as its behaviour
  const statusName = metadata.behaviour !== undefined ? ticketStatusName(metadata.name, metadata.behaviour, t) : null;
  const label = statusName ?? (metadata.name ?? metadata.title ?? metadata.address ?? metadata.ticketName ?? metadata.email ?? metadata.domain ?? metadata.subject) as string | undefined;
  if (label) parts.push(label);

  // The new order of the ticket statuses, by name
  if (Array.isArray(metadata.order)) {
    const order = ticketStatusOrder(metadata.order, t);
    if (order) parts.push(order);
  }

  // Tickets a deleted or deactivated status passed to another one of the same behaviour
  if (typeof metadata.movedTickets === "number" && metadata.movedTickets > 0) {
    const target = ticketStatusName(metadata.movedToName, metadata.behaviour, t);
    parts.push(`${fieldLabel("movedTickets", t)}: ${metadata.movedTickets}${target ? ` → ${target}` : ""}`);
  }

  // Before/after diffs (updates): translated field names, names instead of ids
  const changes = describeChanges(metadata, names, t);
  if (changes.length > 0) parts.push(changes.map(formatChange).join(", "));

  // Comment preview: plain text, also for older entries that stored the HTML
  if (isCommentAction(action)) {
    const preview = commentPreview(metadata.content);
    if (preview) parts.push(`"${preview}"`);
  }

  // Assignment info
  if (metadata.assignee) parts.push(`→ ${metadata.assignee}`);

  // Transfer info
  if (metadata.from && metadata.to) parts.push(`${metadata.from} → ${metadata.to}`);

  // Target (member actions)
  if (metadata.target && !metadata.from) parts.push(String(metadata.target));

  // Role info, translated
  if (metadata.role) {
    const roleKey = `enum.role.${metadata.role}`;
    const role = t(roleKey);
    parts.push(`(${role && role !== roleKey ? role : String(metadata.role)})`);
  }

  // Single settings stored without a before/after pair
  if (metadata.palette) parts.push(`${fieldLabel("palette", t)}: ${formatInlineValue(metadata.palette)}`);
  if (typeof metadata.systemMailboxEnabled === "boolean") {
    parts.push(`${fieldLabel("systemMailboxEnabled", t)}: ${t(metadata.systemMailboxEnabled ? "auditLog.value.yes" : "auditLog.value.no")}`);
  }

  // Batch actions: who they were for, falling back to the count when the entry has no list
  const batchEmails = Array.isArray(metadata.invitations)
    ? (metadata.invitations as { email?: unknown }[]).map((i) => i?.email).filter((e): e is string => typeof e === "string")
    : [];
  if (batchEmails.length > 0) parts.push(listEmails(batchEmails, t));
  else if (metadata.count) parts.push(`×${metadata.count}`);

  // Error info
  if (metadata.error) parts.push(`Error: ${formatInlineValue(metadata.error).slice(0, 80)}`);
  if (metadata.reason) parts.push(reasonLabel(metadata.reason, t).slice(0, 80));

  // Refused route, webhook host
  if (metadata.route) parts.push(`${metadata.method ?? ""} ${metadata.route}`.trim());
  if (metadata.host) parts.push(String(metadata.host));

  // Provider (OAuth)
  if (metadata.provider) parts.push(String(metadata.provider));

  if (parts.length === 0) return <span className="text-xs text-muted">—</span>;
  const joined = parts.join(" — ");
  return <span className="text-xs text-muted">{search ? <HighlightText text={joined} search={search} /> : joined}</span>;
}

const DIFF_KEYS = new Set(["before", "after", "beforeLabels", "afterLabels", "client", "imported"]);

/** A failure reason stored as a code, translated when there is a translation. */
function reasonLabel(reason: unknown, t: (k: any) => string): string {
  const raw = formatInlineValue(reason);
  const key = `auditLog.reason.${raw}`;
  const translated = t(key);
  return translated && translated !== key ? translated : raw;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return isStructuredValue(value) && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Who sent the request (access events) and where an imported row came from, as labelled rows.
 * The proxy's IP is what the X-Forwarded-For header said: informational, a direct caller can fake it.
 */
function contextRows(metadata: Record<string, unknown>, t: (k: any) => string): [string, unknown][] {
  const rows: [string, unknown][] = [];
  const client = asObject(metadata.client);
  if (client) {
    if (client.forwardedFor) rows.push([t("auditLog.detail.forwardedFor"), client.forwardedFor]);
    if (client.ip) rows.push([t("auditLog.detail.ip"), client.ip]);
    if (client.userAgent) rows.push([t("auditLog.detail.userAgent"), client.userAgent]);
  }
  const imported = asObject(metadata.imported);
  if (imported) {
    if (imported.at) rows.push([t("auditLog.detail.importedAt"), imported.at]);
    if (imported.fromWorkspace) rows.push([t("auditLog.detail.importedFrom"), imported.fromWorkspace]);
    if (imported.originalSource) rows.push([t("auditLog.detail.importedSource"), imported.originalSource]);
  }
  return rows;
}

/** Marks entries that did not come from someone using this installation's interface. */
/** The entity column: a link to what the entry is about when it can be opened, else its type as text. */
export function EntityCell({ label, to }: { label: string; to: string | null }) {
  return to
    ? <Link to={to} className="text-xs text-primary hover:underline">{label}</Link>
    : <span className="text-xs text-muted">{label}</span>;
}

/** Who did it: a link to their page when the reader may open it. */
export function PersonCell({ label, to }: { label: string; to: string | null }) {
  return to
    ? <Link to={to} className="text-sm text-body hover:text-primary hover:underline">{label}</Link>
    : <span className="text-sm text-body">{label}</span>;
}

export function SourceBadge({ source, t }: { source: string | null; t: (k: any) => string }) {
  if (source === "import") return <StatusBadge label={t("auditLog.source.import")} color="yellow" size="xs" />;
  if (source === "api") return <StatusBadge label={t("auditLog.source.api")} color="blue" size="xs" />;
  return null;
}

export function MetadataKeyValue({ metadata, action, t, search, names = {}, hideTechnical = false }: { metadata: Record<string, unknown> | null; action: string; t: (k: any) => string; search?: string; names?: ReferenceNames; hideTechnical?: boolean }) {
  if (!metadata) return <span className="text-xs text-muted">—</span>;

  const entries: [string, unknown][] = Object.entries(metadata)
    .filter(([key, val]) => !DIFF_KEYS.has(key) && !(hideTechnical && isTechnicalField(key, val)))
    // Comments as plain text, also for older entries that stored the HTML; failure reasons translated
    .map(([key, val]): [string, unknown] => {
      if (key === "content" && isCommentAction(action)) return [key, commentPreview(val, 300)];
      if (key === "reason") return [key, emailReasonText(metadata, t) ?? reasonLabel(val, t)];
      // A list of addresses or names reads as a list, not as JSON
      if (Array.isArray(val) && val.every((v) => typeof v !== "object" || v === null)) return [key, val.join(", ")];
      if (typeof val === "boolean") return [key, t(val ? "auditLog.value.yes" : "auditLog.value.no")];
      return [key, metadataValueLabel(key, val, t)];
    })
    .map(([key, val]): [string, unknown] => [fieldLabel(key, t), val]);
  entries.push(...contextRows(metadata, t));

  // Merge before/after into diff rows, by field name and with names instead of ids
  for (const change of describeChanges(metadata, names, t)) {
    entries.push([change.label || "before → after", `${change.from} → ${change.to}`]);
  }

  if (entries.length === 0) return <span className="text-xs text-muted">—</span>;

  return (
    <div className="bg-surface-hover rounded p-3 space-y-2">
      {entries.map(([key, val]) => {
        // Older entries may hold objects or arrays: shown as indented JSON, never "[object Object]"
        const text = formatDetailValue(val);
        const content = search ? <HighlightText text={text} search={search} /> : text;
        return (
          <div key={key} className="flex gap-2 items-baseline">
            <span className="text-xs font-body-semibold text-subtle min-w-[80px] shrink-0">{key}</span>
            {isStructuredValue(val) ? (
              <pre className="text-xs text-body whitespace-pre-wrap break-all font-mono m-0 min-w-0">{content}</pre>
            ) : (
              <span className="text-xs text-body break-all">{content}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
