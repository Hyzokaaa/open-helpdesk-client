import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { useSearchParams } from "react-router";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Pagination from "@modules/app/modules/ui/components/Pagination/Pagination";
import SearchInput from "@modules/app/modules/ui/components/SearchInput/SearchInput";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import useTranslation from "@modules/app/i18n/useTranslation";
import useListQuery from "@modules/app/hooks/useListQuery";
import { AI_PROVIDER_NAMES, formatAiPrice } from "../domain/ai-settings";
import AiPriceSourceNote from "./AiPriceSourceNote";
import AiModelPricePanel from "./AiModelPricePanel";
import { AiPriceCatalogStatus, AiPriceListPage, AiPriceListRow, AiProviderId, getAiPriceCatalog, listAiPrices } from "../services/system-ai.service";

type PriceSortField = "model" | "input" | "output";
const SORT_FIELDS: readonly PriceSortField[] = ["model", "input", "output"];
const PROVIDERS = Object.keys(AI_PROVIDER_NAMES) as AiProviderId[];

/** A column with the server field it sorts by, and the classes of its cells only. */
type PriceColumn = TableColumn & { sortField?: PriceSortField; align?: "right"; cellClassName?: string };

const PROVIDER_COLUMN: PriceColumn = { key: "provider", labelKey: "aiPrices.col.provider", className: "hidden sm:table-cell whitespace-nowrap", cellClassName: "text-sm text-muted" };
const PRICE_COLUMNS: PriceColumn[] = [
  { key: "model", labelKey: "aiPrices.col.model", sortField: "model", hideable: false, cellClassName: "text-sm text-heading font-mono whitespace-nowrap" },
  { key: "input", labelKey: "aiPrices.col.input", sortField: "input", align: "right", cellClassName: "text-sm text-right tabular-nums text-body" },
  { key: "output", labelKey: "aiPrices.col.output", sortField: "output", align: "right", cellClassName: "text-sm text-right tabular-nums text-body" },
  { key: "cache", labelKey: "aiPrices.col.cache", align: "right", className: "whitespace-nowrap", cellClassName: "text-sm text-right tabular-nums text-muted" },
  { key: "origin", labelKey: "aiPrices.col.origin", cellClassName: "text-xs whitespace-nowrap" },
];

/**
 * Every model with a price, published or set here, to browse by provider and model and to change
 * one. Says where the published prices come from.
 */
export default function AiPricesView() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const list = useListQuery<PriceSortField>({ storageKey: "admin-ai-prices-page-size", fields: SORT_FIELDS, defaultSort: { by: "model", order: "asc" } });
  const provider = (PROVIDERS as string[]).includes(params.get("provider") ?? "") ? (params.get("provider") as AiProviderId) : "";
  const [data, setData] = useState<AiPriceListPage | null>(null);
  const [status, setStatus] = useState<AiPriceCatalogStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<AiPriceListRow | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    getAiPriceCatalog().then(setStatus).catch(() => setStatus(null));
  }, []);

  const load = useCallback(() => {
    let current = true;
    setFailed(false);
    listAiPrices({ provider: provider || undefined, q: list.query || undefined, sort: list.sort.by, order: list.sort.order, page: list.page, limit: list.limit })
      .then((result) => { if (current) setData(result); })
      .catch(() => { if (current) { setData(null); setFailed(true); } });
    return () => { current = false; };
  }, [provider, list.query, list.sort.by, list.sort.order, list.page, list.limit, round]);
  useEffect(load, [load]);

  const setProvider = (next: string) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next) out.set("provider", next);
      else out.delete("provider");
      out.delete("page");
      return out;
    });

  const sortBy = (field: PriceSortField) => list.sortBy(field, field === "model" ? "asc" : "desc");
  const providerName = (id: string) => AI_PROVIDER_NAMES[id as keyof typeof AI_PROVIDER_NAMES] ?? t("systemAi.provider.compatible");
  // The provider column only while every provider is listed
  const columns = useMemo(() => (provider ? PRICE_COLUMNS : [PROVIDER_COLUMN, ...PRICE_COLUMNS]), [provider]);
  const table = useTableLayout("admin.ai-prices", columns);
  const cache = (r: { cacheRead?: number | null; cacheWrite?: number | null }) =>
    [r.cacheRead, r.cacheWrite].map((v) => (v === null || v === undefined ? "—" : formatAiPrice(v))).join(" / ");

  return (
    <div>
      <p className="text-sm text-muted mb-1">{t("aiPrices.intro")}</p>
      {status && <div className="mb-4"><AiPriceSourceNote status={status} withLicence /></div>}

      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <div className="sm:w-56">
          <Select
            options={["", ...PROVIDERS] as ("" | AiProviderId)[]}
            label={(p) => (p ? providerName(p) : t("aiPrices.allProviders"))}
            value={(p) => p === provider}
            onChange={(p) => setProvider(p)}
            ariaLabel={t("aiPrices.providerFilter")}
          />
        </div>
        <SearchInput value={list.search} onChange={list.setSearch} placeholder={t("aiPrices.searchModels")} />
      </div>

      {failed ? (
        <p className="text-sm text-danger py-6">{t("aiPrices.loadError")}</p>
      ) : data === null ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : data.items.length === 0 ? (
        <p className="text-sm text-muted py-6">{t("aiPrices.empty")}</p>
      ) : (
        <>
          <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
            <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
              <thead>
                <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                  {(col) => (
                    <ColumnHeader key={col.key} layout={table.headerProps(col.key)} className={col.className} field={col.sortField} sort={list.sort} onSort={sortBy} align={col.align}>
                      {t(col.labelKey)}
                    </ColumnHeader>
                  )}
                </LayoutHeaderRow>
              </thead>
              <tbody>
                {data.items.map((row) => {
                  const applied = row.own ?? row.published!;
                  return (
                    <tr key={`${row.provider}/${row.model}`} className="border-b border-border-row last:border-b-0">
                      {table.columns.map((col) => (
                        <td key={col.key} className={clsx("px-4 py-2.5", col.cellClassName, col.className)}>
                          {col.key === "provider" && providerName(row.provider)}
                          {col.key === "model" && (
                            <>
                              {row.model}
                              {!row.own && row.published?.tiers?.length ? (
                                <span className="text-amber-700 dark:text-amber-300"><span aria-hidden="true"> *</span><span className="sr-only"> ({t("aiPrices.tiered")})</span></span>
                              ) : null}
                            </>
                          )}
                          {col.key === "input" && formatAiPrice(applied.input)}
                          {col.key === "output" && formatAiPrice(applied.output)}
                          {col.key === "cache" && cache(applied)}
                          {col.key === "origin" && (row.own ? (
                            <>
                              <span className="block text-primary font-body-medium">{t("aiPrices.origin.own")}</span>
                              {row.published && (
                                <span className="block text-muted">{t("aiPrices.publishedWas").replace("{input}", formatAiPrice(row.published.input)).replace("{output}", formatAiPrice(row.published.output))}</span>
                              )}
                            </>
                          ) : <span className="text-muted">{t("aiPrices.origin.published")}</span>)}
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right">
                        <button type="button" onClick={() => setEditing(row)} className="text-xs text-primary hover:underline px-2 py-1 -mx-2 rounded" aria-label={`${t("aiPrices.edit")}: ${row.model}`}>{t("aiPrices.edit")}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.items.some((r) => !r.own && r.published?.tiers?.length) && (
            <p className="text-exs text-muted mt-2" aria-hidden="true"><span className="text-amber-700 dark:text-amber-300">*</span> {t("aiPrices.tiered")}</p>
          )}
          <Pagination page={list.page} total={data.total} limit={list.limit} onPageChange={list.setPage} onLimitChange={list.setLimit} noun={t("aiPrices.noun")} />
        </>
      )}

      {editing && (
        <Sheet onClose={() => { setEditing(null); setRound((n) => n + 1); }} size="sm" closeLabel={t("common.close")} ariaLabel={editing.model}>
          <div className="p-5 space-y-3">
            <h3 className="text-base font-body-bold text-heading break-all">{providerName(editing.provider)} · {editing.model}</h3>
            <AiModelPricePanel provider={editing.provider} model={editing.model} />
          </div>
        </Sheet>
      )}
    </div>
  );
}
