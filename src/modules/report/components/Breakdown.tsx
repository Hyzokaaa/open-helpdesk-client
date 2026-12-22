export interface BreakdownPart {
  key: string;
  name: string;
  count: number;
  /** Any CSS colour: the one a status has in the workspace, or a theme colour. */
  color: string;
}

/**
 * One whole split into its parts: a thin bar with a segment per part and, under it, each part
 * with its count and its share. For a few parts read at a glance (statuses, satisfaction answers);
 * things compared with each other go in `RankedBars`.
 */
export default function Breakdown({ parts }: { parts: BreakdownPart[] }) {
  const total = parts.reduce((sum, p) => sum + p.count, 0);
  const share = (count: number) => (total === 0 ? 0 : (count / total) * 100);
  const pct = (count: number) => { const s = share(count); return `${s > 0 && s < 1 ? "<1" : Math.round(s)}%`; };

  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {parts.filter((p) => p.count > 0).map((p) => (
          <span key={p.key} title={`${p.name}: ${p.count} (${pct(p.count)})`} className="h-full min-w-1" style={{ width: `${share(p.count)}%`, background: p.color }} />
        ))}
      </div>
      <table className="mt-4 w-full text-sm">
        <tbody>
          {parts.map((p) => (
            <tr key={p.key} className="border-t border-border-row first:border-t-0">
              <th scope="row" className="py-1.5 text-left font-normal text-body">
                <span className="flex items-center gap-2 min-w-0">
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
                  <span className="truncate">{p.name}</span>
                </span>
              </th>
              <td className="py-1.5 pl-3 text-right tabular-nums font-body-semibold text-heading">{p.count}</td>
              <td className="py-1.5 pl-3 w-14 text-right tabular-nums text-muted">{pct(p.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
