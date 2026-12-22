import clsx from "clsx";
import { Link, useNavigate } from "react-router";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import { useEffect, useRef, useState } from "react";
import { useMembershipChanged } from "@modules/workspace/domain/membership-events";
import useWorkspaceMembership from "@modules/workspace/hooks/useWorkspaceMembership";
import useUser from "@modules/user/hooks/useUser";

import { toast } from "react-toastify";
import { teamHasAgents } from "../domain/team-agents";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import Button from "@modules/app/modules/ui/components/Button/Button";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import {
  type Team,
  listTeams,
  createTeam,
  deleteTeam,
} from "../services/team.service";
import AgentMultiSelect, { type AgentMultiSelectHandle, type DepartmentAgentChoice } from "@modules/department/components/AgentMultiSelect";
import { agentsChanged } from "@modules/department/domain/department-agents";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
/** The sheet only creates: a team is edited on its own page. */
type SheetState = { mode: "create" };

/** The table's columns; `className` goes on the header and the cells (hidden on small screens…). */
const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "teams.name", hideable: false },
  { key: "description", labelKey: "teams.description", className: "hidden md:table-cell" },
  { key: "agents", labelKey: "teams.agents" },
];

export default function WorkspaceTeamsPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { user } = useUser();
  const { can } = usePermissions(workspaceSlug);
  const { needsJoin, join, joining } = useWorkspaceMembership(workspaceSlug);
  const agentsRef = useRef<AgentMultiSelectHandle>(null);
  const { t } = useTranslation();
  const table = useTableLayout("workspace.teams", COLUMNS);
  const navigate = useNavigate();

  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [agents, setAgents] = useState<DepartmentAgentChoice[]>([]);
  const agentIds = agents.map((a) => a.userId);
  const [original, setOriginal] = useState({ name: "", description: "", agentIds: [] as string[] });
  const [submitting, setSubmitting] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [showDiscard, setShowDiscard] = useState(false);

  const isDirty = name !== original.name || description !== original.description || agentsChanged(original.agentIds, agentIds);
  const canManage = can(P.TEAM_MANAGE);

  const fetchTeams = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listTeams(workspaceSlug)
      .then(setTeams)
      .catch(() => toast.error(t("common.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchTeams();
  }, [workspaceSlug]);
  // Joining or a role change shows in the agents' roles
  useMembershipChanged(workspaceSlug, fetchTeams);

  const openSheet = (next: SheetState) => {
    setName("");
    setDescription("");
    setAgents([]);
    setOriginal({ name: "", description: "", agentIds: [] });
    setSheet(next);
  };
  // A team is edited, and its agents managed, on its own page
  const teamPage = (team: Team, tab?: string) => navigate(workspacePath(workspaceSlug ?? "", `teams/${team.id}${tab ? `?tab=${tab}` : ""}`));

  const closeSheet = () => setSheet(null);
  const handleClose = () => (isDirty ? setShowDiscard(true) : closeSheet());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug || !sheet) return;
    setSubmitting(true);
    try {
      const created = await createTeam(workspaceSlug, { name, description: description || undefined, memberUserIds: agentIds });
      toast.success(t("teams.created"));
      closeSheet();
      // Straight to its page, where the rest of it is set
      teamPage(created);
    } catch (error) {
      toast.error(t((error as HttpResponseError)?.code === "team-name-taken" ? "teams.nameTaken" : "common.saveError"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteTeam(workspaceSlug, deleteId);
      setDeleteId(null);
      fetchTeams();
      toast.success(t("teams.deleted"));
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  const joinOffer = needsJoin && user ? {
    label: t("departments.notMemberSelf"),
    joining,
    onJoin: async () => {
      if (await join()) {
        const me = { userId: user.id, firstName: user.firstName ?? "", lastName: user.lastName ?? "", email: user.email };
        setAgents((chosen) => (chosen.some((a) => a.userId === user.id) ? chosen : [...chosen, me]));
      }
    },
  } : undefined;

  return (
    <div className="w-full">
      {loading ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : (
        <>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-body-bold text-heading">
            {t("teams.title")} ({teams.length})
          </h2>
          {canManage && (
            <Button size="sm" onClick={() => openSheet({ mode: "create" })}>
              {t("teams.new")}
            </Button>
          )}
        </div>
        {teams.length === 0 ? (
          <EmptyState
            bordered
            icon="teams"
            title={t("emptyState.teams.title")}
            description={t("teams.emptyDescription")}
            action={canManage && <Button size="sm" onClick={() => openSheet({ mode: "create" })}>{t("teams.new")}</Button>}
          />
        ) : (
        <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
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
              {teams.map((team) => (
                <tr key={team.id} className="border-b border-border-row last:border-0 hover:bg-surface-hover transition-colors">
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-2.5", col.className)}>
                      {col.key === "name" && (
                        <Link to={workspacePath(workspaceSlug ?? "", `teams/${team.id}`)} className="text-sm font-body-medium text-heading hover:underline">{team.name}</Link>
                      )}
                      {col.key === "description" && (team.description ? (
                        <span className={clsx("text-sm text-muted truncate block", !table.tableStyle && "max-w-xs")}>{team.description}</span>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      ))}
                      {col.key === "agents" && <AgentsCell team={team} canManage={canManage} onManage={() => teamPage(team, "agents")} />}
                    </td>
                  ))}
                  <td className="px-2 py-2.5 text-right">
                    {canManage && (
                      <ActionMenu label={t("common.moreActions")} items={[
                        { label: t("common.edit"), onClick: () => teamPage(team) },
                        { label: t("teams.manageAgents"), onClick: () => teamPage(team, "agents") },
                        { label: t("teams.stats"), onClick: () => navigate(workspacePath(workspaceSlug ?? "", `teams/${team.id}/stats`)) },
                        { label: t("common.delete"), onClick: () => setDeleteId(team.id), danger: true },
                      ]} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </>
      )}

      {/* Create / Edit Sheet: name, description and agents, all saved together */}
      {sheet && workspaceSlug && (
        <Sheet closeLabel={t("common.close")} onClose={handleClose}>
          <h2 className="text-lg font-body-bold text-heading mb-6">
            {t("teams.new")}
          </h2>
          <form onSubmit={handleSubmit}>
            <FormInput label={t("teams.name")} required>
              <Input placeholder={t("teams.namePlaceholder")} value={name} onChange={setName} autoFocus />
            </FormInput>
            <FormInput label={t("teams.description")}>
              <Input placeholder={t("teams.descriptionPlaceholder")} value={description} onChange={setDescription} />
            </FormInput>
            <FormInput label={t("teams.agents")}>
              {canManage ? (
                <AgentMultiSelect
                  ref={agentsRef}
                  workspaceSlug={workspaceSlug}
                  value={agents}
                  onChange={setAgents}
                  join={joinOffer}
                  canInvite={can(P.WORKSPACE_INVITATIONS_MANAGE)}
                  onlyStaffText={t("teams.onlyTeam")}
                />
              ) : (
                <p className="text-sm text-muted">{agents.map((a) => `${a.firstName} ${a.lastName}`.trim()).filter(Boolean).join(", ") || t("teams.noAgentsChip")}</p>
              )}
              <p className="text-xs text-muted mt-1.5">{t("teams.agentsHelp")}</p>
            </FormInput>
            <div className="flex justify-end gap-3">
              <Button type="button" size="sm" color="light" onClick={handleClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={submitting}>
                {t("teams.create")}
              </Button>
            </div>
          </form>
        </Sheet>
      )}

      {deleteId && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("teams.confirmDelete")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}

      {showDiscard && (
        <ConfirmModal
          title={t("discard.title")}
          message={t("discard.message")}
          confirmLabel={t("discard.confirm")}
          danger
          onConfirm={() => { setShowDiscard(false); closeSheet(); }}
          onCancel={() => setShowDiscard(false)}
        />
      )}
    </div>
  );
}

/** The agents of a row: "No agents" with a way to add them, or their avatars and how many they are. */
function AgentsCell({ team, canManage, onManage }: { team: Team; canManage: boolean; onManage: () => void }) {
  const { t } = useTranslation();
  const count = team.memberCount ?? 0;
  // Members who became contacts are still listed, but nobody works its tickets
  if (count === 0 || !teamHasAgents(team)) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3"><path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm0 3a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-1.5 0v-3A.75.75 0 0 1 8 4.5Zm0 7a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z" /></svg>
          {t("teams.noAgentsChip")}
        </span>
        {canManage && (
          <button type="button" onClick={onManage} className="text-xs text-primary hover:underline cursor-pointer font-body-medium">
            + {t("teams.addAgents")}
            <span className="sr-only"> {t("teams.addAgentsTo").replace("{name}", team.name)}</span>
          </button>
        )}
      </span>
    );
  }
  const shown = (team.members ?? []).slice(0, 3);
  const label = count === 1 ? t("teams.agentCountOne") : t("teams.agentCount").replace("{count}", String(count));
  const content = (
    <>
      <span className="flex -space-x-1.5" aria-hidden="true">
        {shown.map((m) => {
          return (
            <span key={m.userId} title={`${m.firstName} ${m.lastName}`} className="rounded-full ring-2 ring-surface">
              <UserAvatar avatarUrl={m.avatarUrl} userId={m.userId} firstName={m.firstName} lastName={m.lastName} team={isTeamRole(m.role)} size="sm" />
            </span>
          );
        })}
      </span>
      <span className="text-sm text-muted">{label}</span>
    </>
  );
  return canManage ? (
    <button
      type="button"
      onClick={onManage}
      aria-label={`${label} · ${t("teams.manageAgents")} · ${team.name}`}
      className="inline-flex items-center gap-2 cursor-pointer rounded hover:underline"
    >
      {content}
    </button>
  ) : (
    <span className="inline-flex items-center gap-2">{content}</span>
  );
}
