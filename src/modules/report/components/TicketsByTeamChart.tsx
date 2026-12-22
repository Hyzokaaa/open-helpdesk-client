import useTranslation from "@modules/app/i18n/useTranslation";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import ChartCard from "./ChartCard";
import RankedBars from "./RankedBars";

interface Props {
  data: { teamId: string; name: string; open: number; resolved: number }[];
}

/** Each team's tickets: the ones it has open now, and the ones resolved in the period. Each row goes to that team's statistics. */
export default function TicketsByTeamChart({ data }: Props) {
  const { t } = useTranslation();
  const workspaceSlug = useWorkspaceSlug() ?? "";
  if (data.length === 0) return null;
  const rows = data.map((team) => ({ key: team.teamId, name: team.name, values: [team.open, team.resolved], to: workspacePath(workspaceSlug, `teams/${team.teamId}/stats`) }));

  return (
    <ChartCard title={t("reports.byTeam")} hint={t("reports.byTeamHint")}>
      <RankedBars rows={rows} heading={t("reports.colTeam")} series={[{ name: t("reports.teamOpen"), color: "in" }, { name: t("reports.resolved"), color: "done" }]} />
    </ChartCard>
  );
}
