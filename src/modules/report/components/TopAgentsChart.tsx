import useTranslation from "@modules/app/i18n/useTranslation";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import ChartCard, { NoChartData } from "./ChartCard";
import RankedBars from "./RankedBars";
import UserAvatar from "@modules/user/components/UserAvatar";

interface Props {
  data: { resolvedById: string; name: string; resolved: number }[];
}

/** Who resolved the tickets of the period. Each row goes to that agent's statistics. */
export default function TopAgentsChart({ data }: Props) {
  const { t } = useTranslation();
  const workspaceSlug = useWorkspaceSlug() ?? "";
  const rows = [...data].sort((a, b) => b.resolved - a.resolved).map((d) => {
    const [firstName, ...rest] = d.name.split(" ");
    return {
      key: d.resolvedById,
      name: d.name,
      label: <span className="flex items-center gap-2 min-w-0"><UserAvatar userId={d.resolvedById} firstName={firstName} lastName={rest.join(" ")} team size="xs" /><span className="truncate">{d.name}</span></span>,
      values: [d.resolved],
      to: workspacePath(workspaceSlug, `stats/${d.resolvedById}`),
    };
  });

  return (
    <ChartCard title={t("reports.topAgents")}>
      {rows.length === 0 ? <NoChartData text={t("reports.noData")} /> : <RankedBars rows={rows} heading={t("reports.colAgent")} series={[{ name: t("reports.resolved"), color: "done" }]} />}
    </ChartCard>
  );
}
