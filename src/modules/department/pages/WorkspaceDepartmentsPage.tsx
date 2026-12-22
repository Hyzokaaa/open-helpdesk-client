import AssigneeStack from "@modules/ticket/components/AssigneeStack";
import TicketAssigneesModal from "@modules/ticket/components/TicketAssigneesModal";
import { type TicketAssigneeView, assigneeName, refsOf, sameAssigneeRefs } from "@modules/ticket/domain/ticket-assignees";
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { useMembershipChanged } from "@modules/workspace/domain/membership-events";
import useWorkspaceMembership from "@modules/workspace/hooks/useWorkspaceMembership";
import useUser from "@modules/user/hooks/useUser";

import { toast } from "react-toastify";
import { teamHasAgents } from "@modules/team/domain/team-agents";
import TeamMultiSelect from "@modules/team/components/TeamMultiSelect";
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
  type Department,
  listDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  setDepartmentMembers,
} from "../services/department.service";
import AgentMultiSelect, { type AgentMultiSelectHandle, type DepartmentAgentChoice } from "../components/AgentMultiSelect";
import { agentsChanged } from "../domain/department-agents";
import { type Team, listTeams } from "@modules/team/services/team.service";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";
type SheetState = { mode: "create" } | { mode: "edit"; dept: Department };

/** The table's columns; `className` goes on the header and the cells (hidden on small screens…). */
const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "departments.name", hideable: false },
  { key: "description", labelKey: "departments.description", className: "hidden md:table-cell" },
  { key: "agents", labelKey: "departments.agents" },
  { key: "teams", labelKey: "departments.teams", className: "hidden md:table-cell" },
  { key: "newTickets", labelKey: "departments.newTickets", className: "hidden lg:table-cell" },
];

export default function WorkspaceDepartmentsPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { user } = useUser();
  const { can } = usePermissions(workspaceSlug);
  const { needsJoin, join, joining } = useWorkspaceMembership(workspaceSlug);
  const agentsRef = useRef<AgentMultiSelectHandle>(null);
  const { t } = useTranslation();
  const table = useTableLayout("workspace.departments", COLUMNS);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [agents, setAgents] = useState<DepartmentAgentChoice[]>([]);
  const agentIds = agents.map((a) => a.userId);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [original, setOriginal] = useState({ name: "", description: "", agentIds: [] as string[], teamIds: [] as string[] });
  // Where its new tickets go: the queue, or these agents and teams
  const [assignNew, setAssignNew] = useState(false);
  const [newAssignees, setNewAssignees] = useState<TicketAssigneeView[]>([]);
  const [originalNew, setOriginalNew] = useState<TicketAssigneeView[]>([]);
  const [choosingNew, setChoosingNew] = useState(false);
  const newTicketAssignees = assignNew ? refsOf(newAssignees) : [];
  const newDirty = !sameAssigneeRefs(newTicketAssignees, refsOf(originalNew));
  const [submitting, setSubmitting] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [showDiscard, setShowDiscard] = useState(false);

  const teamsDirty = agentsChanged(original.teamIds, teamIds);
  const isDirty = name !== original.name || description !== original.description || agentsChanged(original.agentIds, agentIds) || teamsDirty || newDirty;
  const canManage = can(P.DEPARTMENT_MANAGE);

  const fetchDepartments = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listDepartments(workspaceSlug)
      .then(setDepartments)
      .catch(() => toast.error(t("common.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDepartments();
  }, [workspaceSlug]);
  // The teams a department can have; without them the field says where to create them
  // (the permissions may arrive after the page: it waits for them)
  const canViewTeams = can(P.TEAM_VIEW);
  useEffect(() => {
    if (!workspaceSlug || !canViewTeams) return;
    listTeams(workspaceSlug, { silent: true }).then(setAllTeams).catch(() => setAllTeams([]));
  }, [workspaceSlug, canViewTeams]);
  // Joining or a role change shows in the agents' roles
  useMembershipChanged(workspaceSlug, fetchDepartments);

  const openSheet = (next: SheetState, focusAgents = false) => {
    const dept = next.mode === "edit" ? next.dept : null;
    const chosen = dept?.members ?? [];
    const ids = chosen.map((m) => m.userId);
    setName(dept?.name ?? "");
    setDescription(dept?.description ?? "");
    setAgents(chosen);
    const teamsOf = (dept?.teams ?? []).map((team) => team.id);
    setTeamIds(teamsOf);
    setOriginal({ name: dept?.name ?? "", description: dept?.description ?? "", agentIds: ids, teamIds: teamsOf });
    const goesTo = (dept?.newTicketAssignees ?? []).map((a): TicketAssigneeView => (a.type === "agent" ? { type: "agent", id: a.id, firstName: a.name, lastName: "" } : a as TicketAssigneeView));
    setNewAssignees(goesTo);
    setOriginalNew(goesTo);
    setAssignNew(goesTo.length > 0);
    setSheet(next);
    if (focusAgents) requestAnimationFrame(() => agentsRef.current?.focus());
  };

  const closeSheet = () => setSheet(null);
  const handleClose = () => (isDirty ? setShowDiscard(true) : closeSheet());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug || !sheet) return;
    setSubmitting(true);
    try {
      if (sheet.mode === "create") {
        await createDepartment(workspaceSlug, { name, description: description || undefined, memberUserIds: agentIds, memberTeamIds: teamIds, newTicketAssignees });
        toast.success(t("departments.created"));
      } else {
        if (name !== original.name || description !== original.description || newDirty) {
          await updateDepartment(workspaceSlug, sheet.dept.id, { name, description: description || undefined, ...(newDirty && { newTicketAssignees }) });
        }
        if (agentsChanged(original.agentIds, agentIds) || teamsDirty) {
          await setDepartmentMembers(workspaceSlug, sheet.dept.id, agentIds, teamsDirty ? teamIds : undefined);
        }
        toast.success(t("departments.updated"));
      }
      closeSheet();
      fetchDepartments();
    } catch (error) {
      toast.error(t((error as HttpResponseError)?.code === "department-name-taken" ? "departments.nameTaken" : "common.saveError"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteDepartment(workspaceSlug, deleteId);
      if (sheet?.mode === "edit" && sheet.dept.id === deleteId) closeSheet();
      setDeleteId(null);
      fetchDepartments();
      toast.success(t("departments.deleted"));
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
            {t("departments.title")} ({departments.length})
          </h2>
          {canManage && (
            <Button size="sm" onClick={() => openSheet({ mode: "create" })}>
              {t("departments.new")}
            </Button>
          )}
        </div>
        {departments.length === 0 ? (
          <EmptyState
            bordered
            icon="departments"
            title={t("emptyState.departments.title")}
            description={t("departments.emptyDescription")}
            action={canManage && <Button size="sm" onClick={() => openSheet({ mode: "create" })}>{t("departments.new")}</Button>}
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
              {departments.map((dept) => (
                <tr key={dept.id} className="border-b border-border-row last:border-0 hover:bg-surface-hover transition-colors">
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-2.5", col.className)}>
                      {col.key === "name" && <span className="text-sm font-body-medium text-heading">{dept.name}</span>}
                      {col.key === "description" && (dept.description ? (
                        <span className={clsx("text-sm text-muted truncate block", !table.tableStyle && "max-w-xs")}>{dept.description}</span>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      ))}
                      {col.key === "agents" && <AgentsCell dept={dept} canManage={canManage} onManage={() => openSheet({ mode: "edit", dept }, true)} />}
                      {col.key === "newTickets" && (
                        <span className="text-sm text-muted">{(dept.newTicketAssignees ?? []).map((a) => a.name).join(", ") || t("departments.newTicketsQueue")}</span>
                      )}
                      {col.key === "teams" && ((dept.teams ?? []).length ? (
                        <span className="text-sm text-muted">{dept.teams!.map((team) => team.name).join(", ")}</span>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      ))}
                    </td>
                  ))}
                  <td className="px-2 py-2.5 text-right">
                    {canManage && (
                      <ActionMenu label={t("common.moreActions")} items={[
                        { label: t("common.edit"), onClick: () => openSheet({ mode: "edit", dept }) },
                        { label: t("departments.manageAgents"), onClick: () => openSheet({ mode: "edit", dept }, true) },
                        { label: t("common.delete"), onClick: () => setDeleteId(dept.id), danger: true },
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
            {sheet.mode === "create" ? t("departments.new") : t("departments.editTitle")}
          </h2>
          <form onSubmit={handleSubmit}>
            <FormInput label={t("departments.name")} required>
              <Input placeholder={t("departments.namePlaceholder")} value={name} onChange={setName} autoFocus />
            </FormInput>
            <FormInput label={t("departments.description")}>
              <Input placeholder={t("departments.descriptionPlaceholder")} value={description} onChange={setDescription} />
            </FormInput>
            <FormInput label={t("departments.agents")}>
              {canManage ? (
                <AgentMultiSelect
                  ref={agentsRef}
                  workspaceSlug={workspaceSlug}
                  value={agents}
                  onChange={setAgents}
                  join={joinOffer}
                  canInvite={can(P.WORKSPACE_INVITATIONS_MANAGE)}
                />
              ) : (
                <p className="text-sm text-muted">{agents.map((a) => `${a.firstName} ${a.lastName}`.trim()).filter(Boolean).join(", ") || t(teamIds.length ? "departments.agentsThroughTeams" : "departments.noAgentsChip")}</p>
              )}
              <p className="text-xs text-muted mt-1.5">{t("departments.agentsHelp")}</p>
            </FormInput>
            {can(P.TEAM_VIEW) && (
              <FormInput label={t("departments.teams")}>
                {allTeams.length === 0 ? (
                  <p className="text-sm text-muted">{t("departments.noTeams")}</p>
                ) : canManage ? (
                  // Searched as its agents are: any number of teams works the same. An empty team can be
                  // in a department (its agents may come later); it says so
                  <TeamMultiSelect
                    teams={allTeams}
                    allowEmpty
                    value={teamIds.map((id) => allTeams.find((team) => team.id === id) ?? { id, name: "" })}
                    onChange={(chosen) => setTeamIds(chosen.map((team) => team.id))}
                  />
                ) : (
                  <p className="text-sm text-muted">{allTeams.filter((team) => teamIds.includes(team.id)).map((team) => team.name).join(", ") || "—"}</p>
                )}
                <p className="text-xs text-muted mt-1.5">{t("departments.teamsHelp")}</p>
              </FormInput>
            )}
            <FormInput label={t("departments.newTickets")}>
              <div role="radiogroup" aria-label={t("departments.newTickets")} className="flex flex-col gap-2 text-sm text-body">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="new-tickets" checked={!assignNew} disabled={!canManage} onChange={() => setAssignNew(false)} />
                  {t("departments.newTicketsQueue")}
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="new-tickets"
                    checked={assignNew}
                    disabled={!canManage}
                    onChange={() => { setAssignNew(true); if (!newAssignees.length) setChoosingNew(true); }}
                  />
                  {t("departments.newTicketsAssign")}
                </label>
                {assignNew && (
                  <div className="flex items-center gap-2 pl-6 min-w-0">
                    <AssigneeStack assignees={newAssignees} size="xs" />
                    <span className="truncate">{newAssignees.map(assigneeName).join(", ") || t("departments.newTicketsNobody")}</span>
                    {canManage && (
                      <button type="button" onClick={() => setChoosingNew(true)} className="shrink-0 text-xs text-primary hover:underline cursor-pointer">
                        {t("departments.newTicketsChoose")}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <p className="text-xs text-muted mt-1.5">{t("departments.newTicketsHelp")}</p>
            </FormInput>
            <div className="flex justify-end gap-3">
              <Button type="button" size="sm" color="light" onClick={handleClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={submitting}>
                {sheet.mode === "create" ? t("departments.create") : t("common.save")}
              </Button>
            </div>
          </form>
        </Sheet>
      )}

      {sheet && choosingNew && workspaceSlug && (
        <TicketAssigneesModal
          workspaceSlug={workspaceSlug}
          current={newAssignees}
          t={t}
          texts={{ title: t("departments.newTickets"), message: t("departments.newTicketsHelp"), submit: t("departments.newTicketsUse") }}
          onClose={() => { setChoosingNew(false); if (!newAssignees.length) setAssignNew(false); }}
          onSubmit={(_refs, named) => { setNewAssignees(named); setChoosingNew(false); }}
        />
      )}

      {deleteId && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("departments.confirmDelete")}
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
function AgentsCell({ dept, canManage, onManage }: { dept: Department; canManage: boolean; onManage: () => void }) {
  const { t } = useTranslation();
  const count = dept.memberCount ?? 0;
  // Its agents are those of its teams: nobody is missing while one of them has somebody
  if (count === 0 && (dept.teams ?? []).some(teamHasAgents)) {
    return <span className="text-xs text-muted">{t("departments.agentsThroughTeams")}</span>;
  }
  if (count === 0) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3"><path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm0 3a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-1.5 0v-3A.75.75 0 0 1 8 4.5Zm0 7a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z" /></svg>
          {t("departments.noAgentsChip")}
        </span>
        {canManage && (
          <button type="button" onClick={onManage} className="text-xs text-primary hover:underline cursor-pointer font-body-medium">
            + {t("departments.addAgents")}
            <span className="sr-only"> {t("departments.addAgentsTo").replace("{name}", dept.name)}</span>
          </button>
        )}
      </span>
    );
  }
  const shown = (dept.members ?? []).slice(0, 3);
  const label = count === 1 ? t("departments.agentCountOne") : t("departments.agentCount").replace("{count}", String(count));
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
      aria-label={`${label} · ${t("departments.manageAgents")} · ${dept.name}`}
      className="inline-flex items-center gap-2 cursor-pointer rounded hover:underline"
    >
      {content}
    </button>
  ) : (
    <span className="inline-flex items-center gap-2">{content}</span>
  );
}
