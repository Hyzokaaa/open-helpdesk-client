import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import clsx from "clsx";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import useTranslation from "@modules/app/i18n/useTranslation";
import useListQuery from "@modules/app/hooks/useListQuery";
import { formatUsdCost, monthLabel, parseMonthParam, recentMonths } from "../domain/ai-usage";
import AiUsagePersonCell from "../components/AiUsagePersonCell";
import AiPricesView from "../components/AiPricesView";
import {
  AiFeatureId,
  AiUsageGroupBy,
  AiUsageReport,
  AiUsageSortField,
  getSystemAiUsage,
} from "../services/ai-usage.service";

const SORT_FIELDS: readonly AiUsageSortField[] = ["name", "calls", "inputTokens", "outputTokens", "cost"];
const GROUPS: AiUsageGroupBy[] = ["workspace", "user", "workspace-user"];
const FEATURES: AiFeatureId[] = ["improve", "translate"];

/** A column with the server field it sorts by, and the classes of its cells (numbers to the right). */
type UsageColumn = TableColumn & { sortField?: AiUsageSortField; align?: "right"; cellClassName?: string };

const WORKSPACE_COLUMN: UsageColumn = { key: "workspace", labelKey: "aiUsage.col.workspace", sortField: "name", hideable: false };
const NUMBER_COLUMNS: UsageColumn[] = [
  { key: "calls", labelKey: "aiUsage.col.calls", sortField: "calls", align: "right", cellClassName: "text-right tabular-nums text-body" },
  { key: "inputTokens", labelKey: "aiUsage.col.inputTokens", sortField: "inputTokens", align: "right", cellClassName: "text-right tabular-nums text-muted" },
  { key: "outputTokens", labelKey: "aiUsage.col.outputTokens", sortField: "outputTokens", align: "right", cellClassName: "text-right tabular-nums text-muted" },
  { key: "cost", labelKey: "aiUsage.col.costUsd", sortField: "cost", align: "right", cellClassName: "text-right tabular-nums text-body" },
];

/**
 * What the installation's AI was used for and what it cost, by month: per workspace, per person or
 * both. A workspace opens to its people. Cost is an estimate from the prices in the AI settings.
 */
function AiUsageView() {
  const { t, lang } = useTranslation();
  const [params, setParams] = useSearchParams();
  const list = useListQuery<AiUsageSortField>({ storageKey: "admin-ai-usage-page-size", fields: SORT_FIELDS, defaultSort: { by: "calls", order: "desc" } });
  const months = useMemo(() => recentMonths(new Date()), []);
  const month = parseMonthParam(params.get("month"), new Date());
  const groupBy = (GROUPS as string[]).includes(params.get("group") ?? "") ? (params.get("group") as AiUsageGroupBy) : "workspace";
  const workspaceId = params.get("workspace") ?? "";
  const feature = (FEATURES as string[]).includes(params.get("feature") ?? "") ? (params.get("feature") as AiFeatureId) : undefined;
  const model = params.get("model") ?? "";
  const [data, setData] = useState<AiUsageReport | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  /** A filter changed: back to page 1, the rest kept. */
  const setFilter = (key: string, value: string | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("page");
      return next;
    });

  useEffect(() => {
    let current = true;
    setFailed(false);
    getSystemAiUsage({
      month,
      // Within one workspace, per person; the workspace grouping also brings its name
      groupBy: workspaceId ? "workspace-user" : groupBy,
      workspaceId: workspaceId || undefined,
      feature,
      model: model || undefined,
      q: list.query || undefined,
      sort: list.sort.by,
      order: list.sort.order,
      page: list.page,
      limit: list.limit,
    })
      .then((result) => { if (current) setData(result); })
      .catch(() => { if (current) { setData(null); setFailed(true); } });
    // An answer that arrives after the filters changed is not shown
    return () => { current = false; };
  }, [month, groupBy, workspaceId, feature, model, list.query, list.sort.by, list.sort.order, list.page, list.limit]);

  const effectiveGroup: AiUsageGroupBy = workspaceId ? "user" : groupBy;
  const showsWorkspace = effectiveGroup !== "user";
  const showsUser = effectiveGroup !== "workspace";
  const number = (n: number) => n.toLocaleString(lang);
  // The person sorts by name only when no workspace column already does
  const columns = useMemo<UsageColumn[]>(() => [
    ...(showsWorkspace ? [WORKSPACE_COLUMN] : []),
    ...(showsUser ? [{ key: "person", labelKey: "aiUsage.col.person", sortField: showsWorkspace ? undefined : "name", hideable: false } as UsageColumn] : []),
    ...NUMBER_COLUMNS,
  ], [showsWorkspace, showsUser]);
  const table = useTableLayout("admin.ai-usage", columns);
  const sortBy = (field: AiUsageSortField) => list.sortBy(field, field === "name" ? "asc" : "desc");

  const unpriced = (calls: number) => t(calls === 1 ? "aiUsage.unpricedOne" : "aiUsage.unpriced").replace("{calls}", number(calls));
  const openPrices = () => setParams({ tab: "prices" });

  const openWorkspace = (id: string, name: string | null) => {
    setWorkspaceName(name);
    setFilter("workspace", id);
  };

  return (
    <div>
      <p className="text-sm text-muted mb-4">{t("aiUsage.intro")}</p>

      <div className="flex flex-col lg:flex-row lg:flex-wrap gap-2 mb-3">
        <div className="lg:w-48">
          <Select options={months} label={(m) => monthLabel(m, lang)} value={(m) => m === month} onChange={(m) => setFilter("month", m)} ariaLabel={t("aiUsage.month")} />
        </div>
        {!workspaceId && (
          <div role="group" aria-label={t("aiUsage.groupBy")} className="inline-flex rounded-lg border border-border-input overflow-hidden self-start">
            {GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={g === groupBy}
                onClick={() => setFilter("group", g === "workspace" ? null : g)}
                className={clsx("px-3 py-1.5 text-xs transition-colors border-r last:border-r-0 border-border-input", g === groupBy ? "bg-primary text-white" : "bg-surface text-body hover:bg-surface-hover")}
              >
                {t(`aiUsage.group.${g}` as const)}
              </button>
            ))}
          </div>
        )}
        <div className="lg:w-44">
          <Select
            options={["", ...FEATURES] as ("" | AiFeatureId)[]}
            label={(f) => (f ? t(`aiUsage.feature.${f}` as const) : t("aiUsage.allFeatures"))}
            value={(f) => f === (feature ?? "")}
            onChange={(f) => setFilter("feature", f || null)}
            ariaLabel={t("aiUsage.featureFilter")}
          />
        </div>
        {data && data.models.length > 1 && (
          <div className="lg:w-56">
            <Select
              options={["", ...data.models]}
              label={(m) => m || t("aiUsage.allModels")}
              value={(m) => m === model}
              onChange={(m) => setFilter("model", m || null)}
              ariaLabel={t("aiUsage.modelFilter")}
            />
          </div>
        )}
        <SearchInput
          value={list.search}
          onChange={list.setSearch}
          placeholder={t(effectiveGroup === "workspace" ? "aiUsage.searchWorkspaces" : effectiveGroup === "user" ? "aiUsage.searchPeople" : "aiUsage.searchBoth")}
          className="relative w-full lg:max-w-xs"
        />
      </div>

      {workspaceId && (
        <div className="flex items-center gap-2 mb-3 text-sm">
          <span className="text-muted">{t("aiUsage.inWorkspace")}</span>
          <span className="font-body-semibold text-heading">{data?.items[0]?.workspace?.name ?? workspaceName ?? "…"}</span>
          <button type="button" onClick={() => setFilter("workspace", null)} className="text-primary hover:underline text-xs">{t("aiUsage.allWorkspaces")}</button>
        </div>
      )}

      {data && (
        <p role="status" className="text-sm text-body mb-3" data-testid="ai-usage-totals">
          {t("aiUsage.totals")
            .replace("{calls}", number(data.totals.calls))
            .replace("{input}", number(data.totals.inputTokens))
            .replace("{output}", number(data.totals.outputTokens))}
          {data.totals.cacheTokens > 0 && <> · {t("aiUsage.cacheTokens").replace("{tokens}", number(data.totals.cacheTokens))}</>}
          {" · "}
          <span className="font-body-semibold">{t("aiUsage.estimatedCost").replace("{cost}", formatUsdCost(data.totals.cost))}</span>
          {data.totals.unpricedCalls > 0 && (
            <span className="text-amber-700 dark:text-amber-300">
              {" · "}{unpriced(data.totals.unpricedCalls)}{" "}
              <button type="button" onClick={openPrices} className="underline hover:no-underline">{t("aiUsage.seePrices")}</button>
            </span>
          )}
        </p>
      )}

      {failed ? (
        <p className="text-sm text-danger py-6">{t("aiUsage.loadError")}</p>
      ) : data === null ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : data.items.length === 0 ? (
        <EmptyState bordered icon="aiUsage" title={t(list.query || feature || model ? "aiUsage.noMatches" : "aiUsage.empty")} description={t("aiUsage.emptyHint")} />
      ) : (
        <>
          <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
            <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
              <thead>
                <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                  {(col) => (
                    <ColumnHeader key={col.key} layout={table.headerProps(col.key)} field={col.sortField} sort={list.sort} onSort={sortBy} align={col.align}>
                      {t(col.labelKey)}
                    </ColumnHeader>
                  )}
                </LayoutHeaderRow>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={`${row.workspace?.id ?? ""}/${row.user?.id ?? ""}`} className="border-b border-border-row last:border-b-0">
                    {table.columns.map((col) => (
                      <td key={col.key} className={clsx("px-4 py-3 text-sm", col.cellClassName)}>
                        {col.key === "workspace" && row.workspace && (
                          <button type="button" onClick={() => openWorkspace(row.workspace!.id, row.workspace!.name)} className="inline-flex items-center gap-1 font-body-semibold text-heading hover:text-primary hover:underline text-left">
                            {row.workspace.name ?? t("aiUsage.deletedWorkspace")}
                            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="w-3.5 h-3.5 text-muted shrink-0"><path d="m8 5 5 5-5 5" /></svg>
                            <span className="sr-only">{t("aiUsage.seePeople")}</span>
                          </button>
                        )}
                        {col.key === "person" && <AiUsagePersonCell person={row.user} />}
                        {col.key === "calls" && number(row.calls)}
                        {col.key === "inputTokens" && number(row.inputTokens)}
                        {col.key === "outputTokens" && number(row.outputTokens)}
                        {col.key === "cost" && (
                          <>
                            {formatUsdCost(row.cost)}
                            {row.unpricedCalls > 0 && (
                              <span className="text-amber-700 dark:text-amber-300">
                                <span aria-hidden="true"> *</span>
                                <span className="sr-only"> ({unpriced(row.unpricedCalls)})</span>
                              </span>
                            )}
                          </>
                        )}
                      </td>
                    ))}
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.items.some((r) => r.unpricedCalls > 0) && (
            <p className="text-exs text-muted mt-2" aria-hidden="true"><span className="text-amber-700 dark:text-amber-300">*</span> {t("aiUsage.unpricedLegend")}</p>
          )}
          <Pagination page={list.page} total={data.total} limit={list.limit} onPageChange={list.setPage} onLimitChange={list.setLimit} noun={t("aiUsage.noun")} />
        </>
      )}
    </div>
  );
}

type Tab = "usage" | "prices";
const TABS: Tab[] = ["usage", "prices"];

/** AI in Administration: what was used and what it cost, and the prices that cost it. */
export default function AdminAiUsagePage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "prices" ? "prices" : "usage";
  // Each tab keeps its own search, order and page in the address: a new tab starts clean
  const select = (next: Tab) => { if (next !== tab) setParams(next === "usage" ? {} : { tab: next }); };

  return (
    <div className="w-full">
      <h2 className="text-lg font-body-bold text-heading mb-3">{t("aiUsage.title")}</h2>
      <div role="tablist" aria-label={t("aiUsage.title")} className="flex gap-x-1 border-b border-border-card mb-4">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`ai-tab-${k}`}
            aria-controls="ai-panel"
            aria-selected={k === tab}
            tabIndex={k === tab ? 0 : -1}
            onClick={() => select(k)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              const next = TABS[(TABS.indexOf(k) + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
              select(next);
              document.getElementById(`ai-tab-${next}`)?.focus();
            }}
            className={clsx(
              "whitespace-nowrap px-3 pt-1 pb-2 text-sm -mb-px border-b-2 cursor-pointer transition-colors rounded-t outline-none focus-visible:ring-2 focus-visible:ring-primary",
              k === tab ? "border-primary text-heading font-body-semibold" : "border-transparent text-muted hover:text-body",
            )}
          >
            {t(`aiUsage.tab.${k}` as const)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="ai-panel" aria-labelledby={`ai-tab-${tab}`}>
        {tab === "usage" ? <AiUsageView /> : <AiPricesView />}
      </div>
    </div>
  );
}
