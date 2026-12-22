import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import { type Change, changeText, isGoodNews } from "../domain/change";
import Sparkline from "./Sparkline";

export interface StatTile {
  label: string;
  value: string | number;
  /** What the figure counts, for the pages that explain each one. */
  desc?: string;
  /** A second figure that goes with it ("4 this period", "17 responses"). */
  sub?: string;
  /** How it moved against the period before. */
  change?: Change | null;
  /** Whether a higher figure is good news: it is for tickets resolved, not for hours to answer. Null when it is neither. */
  upIsGood?: boolean | null;
  /** The figure day by day, drawn small beside it. */
  trend?: { values: number[]; color: "in" | "done" };
}

const COLUMNS: Record<number, string> = {
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "md:grid-cols-3 2xl:grid-cols-6",
  7: "lg:grid-cols-4 2xl:grid-cols-7",
  8: "lg:grid-cols-4",
};

function ChangeMark({ change, upIsGood }: { change: Change; upIsGood: boolean | null }) {
  const { t } = useTranslation();
  const good = upIsGood === null ? null : isGoodNews(change, upIsGood);
  // With nothing in the period before there is no share to give: it says where it comes from
  const pct = change.direction === "same" ? ""
    : change.points !== undefined ? t("reports.points").replace("{n}", String(change.points))
    : change.ratio === null ? t("reports.fromZero")
    : changeText(change);
  const said = change.direction === "same" ? t("reports.changeSame") : t(change.direction === "up" ? "reports.changeUp" : "reports.changeDown").replace("{pct}", pct).trim();
  return (
    // One element that says it all: the arrow and the figure for the eye, the sentence for a screen reader
    <span role="img" aria-label={said} className={clsx("inline-flex items-center gap-0.5 text-xs font-body-semibold", good === null ? "text-muted" : good ? "text-good" : "text-bad")}>
      {change.direction === "up" ? "↑" : change.direction === "down" ? "↓" : "="}{pct && ` ${pct}`}
    </span>
  );
}

/**
 * The figures a report or a statistics page opens with, on one surface with a line between them
 * instead of a box around each. `note` says what the changes are measured against.
 */
export default function StatTiles({ tiles, note }: { tiles: StatTile[]; note?: string }) {
  return (
    <div>
      <div className="bg-surface border border-border-card rounded-xl shadow-sm overflow-hidden">
        <dl className={clsx("grid grid-cols-2", COLUMNS[tiles.length] ?? "lg:grid-cols-3")}>
          {tiles.map((tile) => (
            <div key={tile.label} className="-ml-px -mt-px border-l border-t border-border-card p-4 min-w-0">
              <dt className="text-xs font-body-medium text-muted uppercase tracking-wide">{tile.label}</dt>
              <dd className="mt-2 flex items-end justify-between gap-2">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-3xl leading-none font-body-bold text-heading">{tile.value}</span>
                  {tile.change && <ChangeMark change={tile.change} upIsGood={tile.upIsGood === undefined ? true : tile.upIsGood} />}
                </span>
                {tile.trend && <Sparkline values={tile.trend.values} color={tile.trend.color} className="hidden sm:block shrink-0" />}
              </dd>
              {tile.desc && <dd className="text-xs text-muted mt-2">{tile.desc}</dd>}
              {tile.sub && <dd className="text-exs text-subtle mt-0.5">{tile.sub}</dd>}
            </div>
          ))}
        </dl>
      </div>
      {note && <p className="text-xs text-subtle mt-2">{note}</p>}
    </div>
  );
}
