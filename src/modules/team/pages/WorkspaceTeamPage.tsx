import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "react-toastify";
import useTranslation from "@modules/app/i18n/useTranslation";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import { useMembershipChanged } from "@modules/workspace/domain/membership-events";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import Input from "@modules/app/modules/ui/components/Input/Input";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import PersonPageLayout from "@modules/user/components/person/PersonPageLayout";
import { SavedMark, SettingCard, SettingRow } from "@modules/user/components/person/PersonParts";
import { useFieldSave } from "@modules/user/components/person/useFieldSave";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import AgentMultiSelect, { type DepartmentAgentChoice } from "@modules/department/components/AgentMultiSelect";
import { type Department, listDepartments, setTeamDepartments } from "@modules/department/services/department.service";
import { type Team, deleteTeam, listTeams, setTeamMembers, updateTeam } from "../services/team.service";
import { teamHasAgents } from "../domain/team-agents";
import TeamIcon from "../components/TeamIcon";

/** A refused save, said in the reader's language when the server gives the reason. */
const nameTakenAware = (t: (key: "teams.nameTaken") => string) => (error: unknown) => {
  if ((error as HttpResponseError)?.code === "team-name-taken") throw { message: t("teams.nameTaken") };
  throw error;
};

/**
 * A team's own page, as a member's is: who it is on the left (its agents, its departments, what can
 * be done to it), and what can be changed in tabs. Whoever manages teams edits it; the rest read it.
 */
export default function WorkspaceTeamPage() {
  const { teamId = "" } = useParams();
  const workspaceSlug = useWorkspaceSlug();
  const slug = workspaceSlug ?? "";
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { can } = usePermissions(workspaceSlug);
  const canManage = can(P.TEAM_MANAGE);
  const canManageDepartments = can(P.DEPARTMENT_MANAGE);
  const { statusOf, save } = useFieldSave();

  const [team, setTeam] = useState<Team | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(() => {
    if (!workspaceSlug) return;
    Promise.all([listTeams(workspaceSlug), listDepartments(workspaceSlug, { silent: true }).catch(() => [] as Department[])])
      .then(([teams, deps]) => {
        const found = teams.find((x) => x.id === teamId) ?? null;
        if (!found) { setFailed(true); return; }
        setTeam(found);
        setName(found.name);
        setDescription(found.description ?? "");
        setDepartments(deps);
      })
      .catch(() => setFailed(true));
  }, [workspaceSlug, teamId]);
  useEffect(load, [load]);
  // A role change shows in its agents
  useMembershipChanged(workspaceSlug, load);

  const listPath = workspacePath(slug, "teams");
  const notFound = { title: t("teams.notFound"), hint: t("teams.notFoundHint"), icon: "teams" as const };
  if (!team) {
    return <PersonPageLayout backTo={listPath} backLabel={t("teams.title")} identity={null} tabs={[]} failed={failed} notFound={notFound} />;
  }

  const agents: DepartmentAgentChoice[] = (team.members ?? []).map((m) => ({ userId: m.userId, firstName: m.firstName, lastName: m.lastName, avatarUrl: m.avatarUrl }));
  const inDepartments = departments.filter((d) => d.teams?.some((x) => x.id === team.id));
  const update = (patch: Partial<Team>) => setTeam((current) => (current ? { ...current, ...patch } : current));

  const saveText = (field: "name" | "description") => {
    const value = (field === "name" ? name : description).trim();
    const before = field === "name" ? team.name : team.description ?? "";
    if (value === before.trim()) return;
    if (field === "name" && !value) { setName(team.name); return; }
    save(field, async () => {
      await updateTeam(slug, team.id, field === "name" ? { name: value } : { description: value }).catch(nameTakenAware(t));
      update(field === "name" ? { name: value } : { description: value });
    }, () => (field === "name" ? setName(team.name) : setDescription(team.description ?? "")));
  };

  const saveAgents = (next: DepartmentAgentChoice[]) => {
    const before = team.members ?? [];
    update({ members: next.map((a) => ({ userId: a.userId, firstName: a.firstName, lastName: a.lastName, avatarUrl: a.avatarUrl ?? null, role: before.find((m) => m.userId === a.userId)?.role ?? "agent" })) });
    save("agents", async () => { await setTeamMembers(slug, team.id, next.map((a) => a.userId)); load(); }, () => update({ members: before }));
  };

  const toggleDepartment = (departmentId: string) => {
    const ids = inDepartments.map((d) => d.id);
    const next = ids.includes(departmentId) ? ids.filter((id) => id !== departmentId) : [...ids, departmentId];
    save("departments", async () => { await setTeamDepartments(slug, team.id, next); load(); });
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    try {
      await deleteTeam(slug, team.id);
      toast.success(t("teams.deleted"));
      navigate(listPath);
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  const identity = (
    <div className="flex items-start gap-4">
      <TeamIcon size="lg" />
      <div className="min-w-0 flex-1">
        <h1 className="text-lg font-body-bold text-heading break-words">{team.name}</h1>
        {team.description && <p className="text-sm text-muted break-words">{team.description}</p>}
      </div>
    </div>
  );

  const count = team.memberCount ?? 0;
  const facts = [
    { label: t("teams.agents"), value: !teamHasAgents(team) || count === 0 ? t("teams.noAgentsChip") : count === 1 ? t("teams.agentCountOne") : t("teams.agentCount").replace("{count}", String(count)) },
    { label: t("departments.title"), value: inDepartments.length ? inDepartments.map((d) => d.name).join(", ") : "—" },
  ];

  // Its statistics: for whoever sees reports, and for its own agents
  const seesStats = can(P.REPORT_VIEW) || !!team.isMember;
  const menu = [
    ...(seesStats ? [{ label: t("teams.stats"), onClick: () => navigate(workspacePath(slug, `teams/${team.id}/stats`)) }] : []),
    ...(canManage ? [{ label: t("common.delete"), danger: true, onClick: () => setConfirmDelete(true) }] : []),
  ];
  const actions = menu.length ? <ActionMenu label={t("common.moreActions")} items={menu} /> : undefined;

  return (
    <>
      <PersonPageLayout
        backTo={listPath}
        backLabel={t("teams.title")}
        identity={identity}
        facts={facts}
        actions={actions}
        notFound={notFound}
        tabs={[
          {
            id: "details",
            label: t("teams.tabDetails"),
            content: (
              <SettingCard title={t("teams.tabDetails")}>
                <SettingRow label={t("teams.name")} status={statusOf("name")}>
                  {canManage ? (
                    <div className="w-full sm:w-72">
                      <Input value={name} onChange={setName} onBlur={() => saveText("name")} onKeyDown={(e) => { if (e.key === "Enter") saveText("name"); }} ariaLabel={t("teams.name")} />
                    </div>
                  ) : <span className="text-sm text-heading">{team.name}</span>}
                </SettingRow>
                <SettingRow label={t("teams.description")} status={statusOf("description")}>
                  {canManage ? (
                    <div className="w-full sm:w-72">
                      <Input value={description} placeholder={t("teams.descriptionPlaceholder")} onChange={setDescription} onBlur={() => saveText("description")} onKeyDown={(e) => { if (e.key === "Enter") saveText("description"); }} ariaLabel={t("teams.description")} />
                    </div>
                  ) : <span className="text-sm text-heading">{team.description || "—"}</span>}
                </SettingRow>
              </SettingCard>
            ),
          },
          {
            id: "agents",
            label: t("teams.agents"),
            content: (
              <SettingCard title={t("teams.agents")} hint={t("teams.onlyTeam")}>
                <div className="min-h-4 -mt-1 mb-2"><SavedMark status={statusOf("agents")} /></div>
                {canManage ? (
                  <AgentMultiSelect workspaceSlug={slug} value={agents} onChange={saveAgents} canInvite={can(P.WORKSPACE_INVITATIONS_MANAGE)} onlyStaffText={t("teams.onlyTeam")} />
                ) : (
                  <ul className="space-y-2">
                    {(team.members ?? []).map((m) => (
                      <li key={m.userId} className="flex items-center gap-2 text-sm text-heading">
                        <UserAvatar avatarUrl={m.avatarUrl} userId={m.userId} firstName={m.firstName} lastName={m.lastName} team={isTeamRole(m.role)} size="xs" />
                        {`${m.firstName} ${m.lastName}`.trim()}
                      </li>
                    ))}
                    {(team.members ?? []).length === 0 && <li className="text-sm text-muted">{t("teams.noAgentsChip")}</li>}
                  </ul>
                )}
              </SettingCard>
            ),
          },
          {
            id: "departments",
            label: t("departments.title"),
            content: (
              <SettingCard title={t("departments.title")} hint={t("teams.departmentsHint")}>
                <div className="min-h-4 -mt-1 mb-2"><SavedMark status={statusOf("departments")} /></div>
                {departments.length === 0 ? (
                  <p className="text-sm text-muted">{t("teams.noDepartments")}</p>
                ) : (
                  <ul className="space-y-2">
                    {departments.map((d) => {
                      const on = inDepartments.some((x) => x.id === d.id);
                      return (
                        <li key={d.id}>
                          <label className="flex items-center gap-2 text-sm text-heading">
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={!canManageDepartments || statusOf("departments") === "saving"}
                              onChange={() => toggleDepartment(d.id)}
                              className="size-4 accent-primary"
                            />
                            {d.name}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SettingCard>
            ),
          },
        ]}
      />
      {confirmDelete && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("teams.confirmDelete")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}
