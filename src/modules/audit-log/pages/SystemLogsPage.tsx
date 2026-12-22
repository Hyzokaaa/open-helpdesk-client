import LogEntryPanel from "../components/LogEntryPanel";
import { actionLabelKey, codeLabel, isSkippedEmailSend } from "../domain/audit-summary";
import clsx from "clsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import { scrollToTopOf } from "@modules/app/domain/core/scroll-root";
import Button from "@modules/app/modules/ui/components/Button/Button";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import { DEFAULT_PAGE_SIZE, readPageSize, savePageSize } from "@modules/app/domain/core/pagination";
import { LOCAL_STORAGE_KEY } from "@modules/app/domain/core/local-storage";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import FilterPopover, { FilterChip, buildInitialState, getActiveFilterCount, getFilterChips, removeFilterChip, selectedValues, type FilterSection, type FilterState } from "@modules/app/modules/ui/components/FilterPopover/FilterPopover";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import {
  AuditLogItem,
  AuditLogFilters,
  listAllAuditLog,
} from "../services/audit-log.service";
import { EntityCell, MetadataSummary, PersonCell, SourceBadge } from "./WorkspaceAuditLogPage";
import { auditEntityLink, auditPersonLink, auditRemedyLink } from "../domain/audit-entity-link";
import { actionOptions, entityTypeLabel } from "../domain/audit-actions";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";

/** The "View" button is not a column: it sits in the last cell, under the columns button. */
const COLUMNS: TableColumn[] = [
  { key: "date", labelKey: "auditLog.col.date" },
  { key: "level", labelKey: "auditLog.col.level" },
  { key: "category", labelKey: "auditLog.col.category" },
  { key: "action", labelKey: "auditLog.col.action", hideable: false },
  { key: "entity", labelKey: "auditLog.col.entity" },
  { key: "user", labelKey: "auditLog.col.user" },
  { key: "details", labelKey: "auditLog.col.details" },
];

const CATEGORIES = [
  "ticket",
  "workspace",
  "user",
  "email",
  "config",
  "knowledge-base",
  "system",
  "billing",
  "security",
];

const LEVELS = ["info", "warning", "error"];

const SOURCES = ["ui", "api", "email", "portal", "import", "system", "webhook", "scheduler"];

const CATEGORY_COLORS: Record<string, "primary" | "yellow" | "green" | "red" | "gray" | "blue"> = {
  ticket: "blue",
  workspace: "green",
  user: "primary",
  email: "yellow",
  config: "gray",
  "knowledge-base": "primary",
  system: "red",
  billing: "green",
  security: "red",
};

const ACTION_COLORS: Record<string, "primary" | "yellow" | "green" | "red" | "gray" | "blue"> = {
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
  "comment-created": "primary",
  "workspace-created": "green",
  "workspace-updated": "blue",
  "workspace-deleted": "red",
  "workspace-exported": "blue",
  "workspace-export-created": "blue",
  "workspace-export-link-downloaded": "blue",
  "workspace-import-completed": "green",
  "workspace-import-failed": "red",
  "member-added": "green",
  "member-removed": "red",
  "member-role-changed": "yellow",
  "member-emails-changed": "yellow",
  "user-created": "green",
  "user-activated": "green",
  "user-deactivated": "red",
  "user-emails-changed": "yellow",
  "user-admin-toggled": "yellow",
  "user-signed-up": "green",
  "user-logged-in": "blue",
  "user-email-changed": "yellow",
  "user-login-failed": "red",
  "user-oauth-login-failed": "red",
  "user-password-change-failed": "red",
  "user-password-reset-failed": "red",
  "permission-denied": "red",
  "api-session-exchanged": "yellow",
  "session-handed-over": "blue",
  "email-received": "blue",
  "email-sent": "green",
  "email-send-failed": "red",
  "email-sent-copy-failed": "yellow",
  "email-sender-configured": "green",
  "email-sender-deleted": "red",
  "mailbox-created": "green",
  "mailbox-create-failed": "red",
  "mailbox-updated": "blue",
  "mailbox-deleted": "red",
  "system-analytics-updated": "blue",
  "system-admin-email-sent": "blue",
  "system-notification-settings-updated": "blue",
  "workspace-creation-policy-updated": "yellow",
  "workspace-custom-domain-verification-failed": "red",
  "workspace-custom-domain-check-failed": "yellow",
  "workspace-custom-domain-distrusted": "red",
  "workspace-custom-domain-recovered": "green",
  "subscription-created": "green",
  "subscription-updated": "blue",
  "discount-created": "yellow",
  "discount-updated": "yellow",
  "announcements-consent-given": "green",
  "announcements-consent-withdrawn": "yellow",
  "subscription-cancelled": "red",
  "subscription-reactivated": "green",
  "subscription-seats-changed": "blue",
  "subscription-changed-by-admin": "yellow",
  "subscription-downgraded": "red",
  "subscription-plan-activated": "green",
  "payment-received": "green",
  "payment-webhook-rejected": "red",
  "payment-unexpected-currency": "yellow",
  "payment-agents-below-checkout": "yellow",
  "subscription-access-restricted": "red",
  "subscription-agents-charge-failed": "red",
  "subscription-agents-changed": "blue",
  "subscription-checkout-started": "blue",
  "subscription-past-due": "yellow",
  "subscription-access-restored": "green",
  "payment-failed": "red",
  "payment-method-update-started": "blue",
  "payment-method-updated": "green",
  "payment-invoice-opened": "gray",
  "payment-refunded": "yellow",
  "payment-credited": "blue",
  "payment-disputed": "red",
  "payment-adjusted": "gray",
  "subscription-access-refused": "yellow",
  "subscription-access-granted": "green",
  "subscription-enterprise-granted": "green",
  "subscription-enterprise-removed": "yellow",
  "subscription-trial-already-started": "gray",
  "founding-discount-applied": "green",
  "founding-discount-removed": "yellow",
  "payment-settings-changed": "blue",
  "payment-connection-tested": "gray",
  "subscription-migrated": "blue",
  "subscription-migration-summary": "blue",
  "email-processing-failed": "red",
};

const LEVEL_COLORS: Record<string, string> = {
  info: "text-muted",
  warning: "text-yellow-600",
  error: "text-red-500 font-body-semibold",
};

/** A send left out on purpose is not a failure: grey, not red */
function actionColor(action: string, metadata: Record<string, unknown> | null): (typeof ACTION_COLORS)[string] {
  return isSkippedEmailSend(action, metadata) ? "gray" : ACTION_COLORS[action] ?? "gray";
}

export default function SystemLogsPage() {
  const { t } = useTranslation();
  const table = useTableLayout("system.logs", COLUMNS);
  const formatDate = useFormatDate();

  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<AuditLogFilters>(() => ({ page: 1, limit: readPageSize(LOCAL_STORAGE_KEY.PAGE_SIZE_AUDIT) }));
  const listTopRef = useRef<HTMLDivElement>(null);
  const [searchInput, setSearchInput] = useState("");

  const filterSections: FilterSection[] = useMemo(() => [
    { key: "actions", label: t("auditLog.col.action"), type: "multi", options: actionOptions("system", t as (k: string) => string) },
    { key: "categories", label: t("auditLog.col.category"), type: "multi", options: CATEGORIES.map(c => ({ value: c, label: c })) },
    { key: "levels", label: t("auditLog.col.level"), type: "multi", options: LEVELS.map(l => ({ value: l, label: codeLabel("auditLog.level", l, t) })) },
    { key: "sources", label: t("auditLog.col.source"), type: "multi", options: SOURCES.map(s => ({ value: s, label: codeLabel("auditLog.source", s, t) })) },
  ], [t]);

  const [filterState, setFilterState] = useState<FilterState>(() => buildInitialState(filterSections));

  const handleFilterChange = (newState: FilterState) => {
    setFilterState(newState);
    const getSelected = (key: string) => selectedValues(newState, key);
    setFilters({
      ...filters,
      actions: getSelected("actions"),
      categories: getSelected("categories"),
      levels: getSelected("levels"),
      sources: getSelected("sources"),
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
    setLoading(true);
    listAllAuditLog(filters)
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLog();
  }, [filters]);


  return (
    <div className="w-full">
      <h2 className="text-lg font-body-bold text-heading mb-4">{t("auditLog.systemTitle")}</h2>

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
              clearTimeout((window as any).__sysAuditSearchTimer);
              (window as any).__sysAuditSearchTimer = setTimeout(() => {
                setFilters(f => ({ ...f, search: val || undefined, page: 1 }));
              }, 500);
            }}
            placeholder={t("auditLog.search")}
            className="w-full pl-8 pr-3 py-1.5 rounded-input border-input bg-surface text-sm text-body placeholder:text-muted focus:outline-none focus:border-primary-400 transition-colors"
          />
        </div>
        <input
          type="date"
          value={filters.dateFrom ?? ""}
          onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value || undefined, page: 1 })}
          className={inputClass({ size: "sm", full: false, extra: "!w-36" })}
          placeholder={t("auditLog.filterFrom")}
        />
        <input
          type="date"
          value={filters.dateTo ?? ""}
          onChange={(e) => setFilters({ ...filters, dateTo: e.target.value || undefined, page: 1 })}
          className={inputClass({ size: "sm", full: false, extra: "!w-36" })}
          placeholder={t("auditLog.filterTo")}
        />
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
      ) : items.length === 0 ? (
        activeFilterCount > 0 || filters.search ? (
          <EmptyState
            bordered
            variant="no-results"
            icon="adminLogs"
            title={t("emptyState.auditLog.noResults")}
            description={t("emptyState.noResultsHint")}
            action={activeFilterCount > 0 && (
              <Button size="sm" color="light" onClick={() => { setFilterState(buildInitialState(filterSections)); setFilters((f) => ({ page: 1, limit: f.limit })); }}>
                {t("emptyState.clearFilters")}
              </Button>
            )}
          />
        ) : (
          <EmptyState bordered icon="adminLogs" title={t("emptyState.auditLog.title")} />
        )
      ) : (
        <>
          {/* While the next page loads, the rows stay in place, dimmed */}
          <div ref={listTopRef} aria-busy={loading || undefined} className="bg-surface border border-border-card rounded-lg">
          <div className={`overflow-x-auto rounded-lg transition-opacity ${loading ? "opacity-50 pointer-events-none" : ""}`}>
            <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
              <thead>
                <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                  {(col) => (
                    <ColumnHeader key={col.key} layout={table.headerProps(col.key)} className={col.className}>
                      {t(col.labelKey)}
                    </ColumnHeader>
                  )}
                </LayoutHeaderRow>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-border-row">
                    {table.columns.map((col) => (
                      <td key={col.key} className={clsx("px-4 py-3", col.className)}>
                        {col.key === "date" && (
                          <span className="text-xs text-muted whitespace-nowrap">
                            {formatDate(item.createdAt)}
                          </span>
                        )}
                        {col.key === "level" && (
                          <span className={`text-xs ${LEVEL_COLORS[item.level] ?? "text-muted"}`}>
                            {t(`auditLog.level.${item.level}` as any)}
                          </span>
                        )}
                        {col.key === "category" && (
                          <StatusBadge
                            label={item.category}
                            color={CATEGORY_COLORS[item.category] ?? "gray"}
                            size="xs"
                          />
                        )}
                        {col.key === "action" && (
                          <div className="flex flex-wrap items-center gap-1">
                            <StatusBadge
                              label={t(actionLabelKey(item.action, item.metadata) as any) ?? item.action}
                              color={actionColor(item.action, item.metadata)}
                              size="xs"
                            />
                            <SourceBadge source={item.source} t={t} />
                          </div>
                        )}
                        {col.key === "entity" && <EntityCell label={entityTypeLabel(item.entityType, t as (k: string) => string)} to={auditEntityLink(item, { scope: "system", workspaceSlug: item.workspaceSlug ?? null, can: () => true })} />}
                        {col.key === "user" && (
                          <PersonCell
                            label={item.userName ?? (item.userId ? item.userId.slice(0, 8) + "..." : t("auditLog.system"))}
                            to={auditPersonLink(item.userId, { scope: "system", workspaceSlug: null, can: () => true })}
                          />
                        )}
                        {col.key === "details" && <MetadataSummary metadata={item.metadata} action={item.action} t={t} search={filters.search} />}
                      </td>
                    ))}
                    <td className="px-4 py-3">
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
          actor={selected.userName ?? (selected.userId ? selected.userId.slice(0, 8) + "..." : t("auditLog.system"))}
          actionColor={actionColor(selected.action, selected.metadata)}
          entityTypeLabel={entityTypeLabel(selected.entityType, t as (k: string) => string)}
          onClose={() => setSelected(null)}
          search={filters.search}
          technicalRows={[[t("auditLog.detail.workspaceId"), selected.workspaceId ?? "—"]]}
          entityLink={auditEntityLink(selected, { scope: "system", workspaceSlug: selected.workspaceSlug ?? null, can: () => true })}
          remedyLink={auditRemedyLink(selected, { scope: "system", workspaceSlug: selected.workspaceSlug ?? null, can: () => true })}
        />
      )}
    </div>
  );
}

