import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useTranslation from "@modules/app/i18n/useTranslation";
import useDebouncedValue from "@modules/app/hooks/useDebouncedValue";
import { readPageSize, savePageSize } from "@modules/app/domain/core/pagination";
import { ListSort, nextSort, parseSearchParam } from "@modules/app/domain/core/list-query";
import { monthLabel, recentMonths, usageMonth } from "@modules/admin/domain/ai-usage";
import AiUsagePersonCell from "@modules/admin/components/AiUsagePersonCell";
import { AiUsageSortField, WorkspaceAiUsageReport, getWorkspaceAiUsage } from "@modules/admin/services/ai-usage.service";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";

type WorkspaceSortField = Exclude<AiUsageSortField, "cost">;

/** A column of the usage table: the field it sorts by (none for the per-feature counts) and its cells' classes. */
interface UsageColumn extends TableColumn {
  field?: WorkspaceSortField;
  cellClassName: string;
}

const NUMBER_CELL = "text-right tabular-nums text-muted";
const COLUMNS: UsageColumn[] = [
  { key: "name", labelKey: "aiUsage.col.person", field: "name", hideable: false, cellClassName: "" },
  { key: "calls", labelKey: "aiUsage.col.calls", field: "calls", cellClassName: "text-right tabular-nums text-body" },
  { key: "improve", labelKey: "aiUsage.feature.improve", cellClassName: NUMBER_CELL },
  { key: "translate", labelKey: "aiUsage.feature.translate", cellClassName: NUMBER_CELL },
  { key: "inputTokens", labelKey: "aiUsage.col.inputTokens", field: "inputTokens", cellClassName: NUMBER_CELL },
  { key: "outputTokens", labelKey: "aiUsage.col.outputTokens", field: "outputTokens", cellClassName: NUMBER_CELL },
];

const PAGE_SIZE_KEY = "workspace-ai-usage-page-size";

/**
 * The workspace's AI use for a month, per person and feature, in tokens. Kept in the component
 * rather than the address: the settings also open in a panel over other pages.
 */
export default function WorkspaceAiUsageSettings({ slug }: { slug: string }) {
  const { t, lang } = useTranslation();
  const months = useMemo(() => recentMonths(new Date()), []);
  const [month, setMonth] = useState(() => usageMonth(new Date()));
  const [search, setSearch] = useState("");
  const query = parseSearchParam(useDebouncedValue(search));
  const [sort, setSort] = useState<ListSort<WorkspaceSortField>>({ by: "calls", order: "desc" });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(() => readPageSize(PAGE_SIZE_KEY));
  const [data, setData] = useState<WorkspaceAiUsageReport | null>(null);
  const [failed, setFailed] = useState(false);
  const table = useTableLayout("workspace.ai-usage", COLUMNS);

  useEffect(() => setPage(1), [month, query, sort.by, sort.order, limit]);

  useEffect(() => {
    let current = true;
    setFailed(false);
    getWorkspaceAiUsage(slug, { month, q: query || undefined, sort: sort.by, order: sort.order, page, limit })
      .then((result) => { if (current) setData(result); })
      .catch(() => { if (current) { setData(null); setFailed(true); } });
    return () => { current = false; };
  }, [slug, month, query, sort.by, sort.order, page, limit]);

  const number = (n: number) => n.toLocaleString(lang);
  const sortBy = (field: WorkspaceSortField) => setSort((s) => nextSort(s, field, field === "name" ? "asc" : "desc"));

  return (
    <div data-setting="workspace-ai-usage" className="space-y-3">
      <p className="text-xs text-muted">{t("aiUsage.workspaceIntro")}</p>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="sm:w-48">
          <Select options={months} label={(m) => monthLabel(m, lang)} value={(m) => m === month} onChange={setMonth} ariaLabel={t("aiUsage.month")} />
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder={t("aiUsage.searchPeople")} />
      </div>

      {data && (
        <p role="status" className="text-sm text-body">
          {t("aiUsage.totals")
            .replace("{calls}", number(data.totals.calls))
            .replace("{input}", number(data.totals.inputTokens))
            .replace("{output}", number(data.totals.outputTokens))}
        </p>
      )}

      {failed ? (
        <p className="text-sm text-danger py-4">{t("aiUsage.loadError")}</p>
      ) : data === null ? (
        <div className="flex justify-center py-8"><Spinner width={20} /></div>
      ) : data.items.length === 0 ? (
        <p className="text-sm text-muted py-4">{t(query ? "aiUsage.noMatches" : "aiUsage.empty")}</p>
      ) : (
        <>
          <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
            <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
              <thead>
                <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                  {(col) => (
                    <ColumnHeader
                      key={col.key}
                      layout={table.headerProps(col.key)}
                      field={col.field}
                      sort={sort}
                      onSort={col.field ? sortBy : undefined}
                      align={col.key === "name" ? "left" : "right"}
                    >
                      {t(col.labelKey)}
                    </ColumnHeader>
                  )}
                </LayoutHeaderRow>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={row.user.id ?? "none"} className="border-b border-border-row last:border-b-0">
                    {table.columns.map((col) => (
                      <td key={col.key} className={clsx("px-4 py-3 text-sm", col.cellClassName)}>
                        {col.key === "name" && <AiUsagePersonCell person={row.user} />}
                        {col.key === "calls" && number(row.calls)}
                        {col.key === "improve" && number(row.features.improve.calls)}
                        {col.key === "translate" && number(row.features.translate.calls)}
                        {col.key === "inputTokens" && number(row.inputTokens)}
                        {col.key === "outputTokens" && number(row.outputTokens)}
                      </td>
                    ))}
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            total={data.total}
            limit={limit}
            onPageChange={setPage}
            onLimitChange={(l) => { savePageSize(PAGE_SIZE_KEY, l); setLimit(l); }}
            noun={t("aiUsage.nounPeople")}
            size="sm"
          />
        </>
      )}
    </div>
  );
}
