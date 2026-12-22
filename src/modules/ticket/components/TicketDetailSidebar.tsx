import TeamBadge from "./TeamBadge";
import { directAgentIds } from "../domain/ticket-assignees";
import useTranslation from "@modules/app/i18n/useTranslation";
import Card from "@modules/app/modules/ui/components/Card/Card";
import Select from "@modules/app/modules/ui/components/Select/Select";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import MemberLink, { MemberCardTrigger } from "./MemberLink";
import PropertyRow from "./PropertyRow";
import TagSelector from "@modules/tag/components/TagSelector";
import CustomFieldsForm from "@modules/custom-field/components/CustomFieldsForm";
import PendingTransferCard from "./PendingTransferCard";
import TicketFollowersCard from "./TicketFollowersCard";
import TicketDetailsCard from "./TicketDetailsCard";
import CustomFieldsReadonly from "./CustomFieldsReadonly";
import {
  STATUSES,
  PRIORITIES,
  PRIORITY_COLORS,
} from "../domain/ticket-enums";
import { statusesFrom } from "../domain/ticket-reopen";
import TicketStatusBadge from "@modules/ticket-status/components/TicketStatusBadge";
import { useTicketStatuses } from "@modules/ticket-status/hooks/useTicketStatuses";
import { statusOf, statusesFor, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import { listCategories } from "@modules/project/services/project.service";
import type { TicketDetail, PendingTransfer, TicketParticipant } from "../services/ticket.service";
import type { Draft } from "../hooks/useTicketEdit";
import type { TicketCategoryDto, Project } from "@modules/project/services/project.service";
import type { SlaPolicy } from "@modules/workspace/services/workspace.service";
import type { CardMember } from "./MemberLink";
import type { Tag } from "@modules/tag/services/tag.service";
import type { Department } from "@modules/department/services/department.service";
import type { Organization } from "@modules/organization/services/organization.service";
import type { CustomFieldDefinition } from "@modules/custom-field/domain/custom-field-types";

interface TicketDetailSidebarProps {
  ticket: TicketDetail;
  draft: Draft | null;
  setDraft: React.Dispatch<React.SetStateAction<Draft | null>>;
  isEditing: boolean;
  canChangeStatus: boolean;
  canEditFields: boolean;
  canAssign: boolean;
  canManageFollowers: boolean;
  /** Admins, supervisors and whoever has the ticket: they choose its collaborators. */
  canManageCollaborators?: boolean;
  canEditTags: boolean;
  canEditCustomFields: boolean;
  isTerminal: boolean;
  pendingTransfer: PendingTransfer | null;
  participants: TicketParticipant[];
  /** The people of the ticket with a card (role, photo); empty for whoever may not see the members. */
  members: readonly CardMember[];
  wsCategories: TicketCategoryDto[];
  wsProjects: Project[];
  editCategories: TicketCategoryDto[];
  setEditCategories: React.Dispatch<React.SetStateAction<TicketCategoryDto[]>>;
  workspaceTags: Tag[];
  departments: Department[];
  organizations: Organization[];
  customFieldDefs: CustomFieldDefinition[];
  slaPolicy: SlaPolicy | null;
  workspaceSlug: string | undefined;
  ticketId: string | undefined;
  userId: string | undefined;
  /** Of the staff (or a system admin): a customer is never told about the teams on it. */
  viewerIsStaff?: boolean;
  getMemberName: (id: string) => string;
  /** Member entry, or the name the ticket carries when the caller cannot list members. */
  getPerson?: (id: string) => { firstName: string; lastName: string; avatarUrl?: string | null; role?: string } | undefined;
  fetchTicket: (refreshActivity?: boolean) => void;
  fetchParticipants: () => void;
  handleDraftStatusChange: (status: string) => void;
  navigate: (path: string) => void;
  formatDate: (date: string) => string;
  t: (key: any) => string;
  tEnum: (prefix: string, value: string) => string;
}

const EMPTY = <span className="text-xs text-muted">—</span>;

export default function TicketDetailSidebar({
  ticket, draft, setDraft,
  isEditing,
  canChangeStatus, canEditFields, canAssign, canManageFollowers, canManageCollaborators, canEditTags, canEditCustomFields,
  isTerminal,
  pendingTransfer, participants, members,
  wsCategories, wsProjects, editCategories, setEditCategories,
  workspaceTags, departments, organizations,
  customFieldDefs,
  slaPolicy,
  workspaceSlug, ticketId, userId, viewerIsStaff = true,
  getMemberName, getPerson, fetchTicket, fetchParticipants,
  handleDraftStatusChange,
  navigate, formatDate, t, tEnum,
}: TicketDetailSidebarProps) {
  // The reader's language, for the statuses' names
  const { lang } = useTranslation();
  const editing = isEditing && draft !== null;
  const v = draft ?? ticket;
  const ticketStatuses = useTicketStatuses(workspaceSlug);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="text-xs text-muted font-body-bold uppercase tracking-wider mb-2">
          {t("ticketDetail.properties")}
        </p>

        <div className="divide-y divide-border-card/50">
          <PropertyRow label={t("ticketDetail.status")} control={editing && canChangeStatus}>
            {editing && canChangeStatus ? (
              // A closed ticket only moves between closed statuses here; it goes back to work by reopening
              <Select
                options={statusesFor(ticketStatuses.statuses, statusesFrom(ticket.status), ticket.statusId)}
                label={(s) => ticketStatusLabel(s, t as (key: string) => string, lang)}
                value={(s) => s.id === v.statusId}
                onChange={(s) => handleDraftStatusChange(s.id)}
              />
            ) : (
              <TicketStatusBadge status={statusOf(v, ticketStatuses.byId)} size="sm" />
            )}
          </PropertyRow>

          <PropertyRow label={t("ticketDetail.priority")} control={editing && canEditFields}>
            {editing && canEditFields ? (
              <Select
                options={[...PRIORITIES]}
                label={(p) => tEnum("priority", p)}
                value={(p) => p === v.priority}
                onChange={(p) => setDraft((d) => d ? { ...d, priority: p } : d)}
              />
            ) : (
              <StatusBadge label={tEnum("priority", v.priority)} color={PRIORITY_COLORS[v.priority] || "gray"} size="sm" />
            )}
          </PropertyRow>

          {wsProjects.length > 0 && (
            <PropertyRow label={t("ticketDetail.project")} control={editing && canEditFields}>
              {editing && canEditFields ? (
                <Select
                  options={[{ id: "", name: "—", description: null } as Project, ...wsProjects]}
                  label={(p) => p.name}
                  value={(p) => p.id === (v.projectId ?? "")}
                  onChange={(p) => {
                    const newProjectId = p.id || null;
                    setDraft((d) => d ? { ...d, projectId: newProjectId } : d);
                    if (newProjectId && workspaceSlug) {
                      listCategories(workspaceSlug, newProjectId, { lang }).then((cats) => {
                        const inProject = cats.filter((c) => c.inProject);
                        setEditCategories(inProject.length > 0 ? inProject : wsCategories);
                        if (draft && inProject.length > 0 && !inProject.some((c) => c.id === draft.categoryId)) {
                          const def = inProject[0];
                          if (def) setDraft((d) => d ? { ...d, categoryId: def.id } : d);
                        }
                      });
                    } else {
                      setEditCategories(wsCategories);
                    }
                  }}
                />
              ) : v.projectId ? (
                <StatusBadge label={wsProjects.find((p) => p.id === v.projectId)?.name ?? "—"} color="primary" size="sm" />
              ) : EMPTY}
            </PropertyRow>
          )}

          <PropertyRow label={t("ticketDetail.category")} control={editing && canEditFields}>
            {editing && canEditFields ? (
              <Select
                options={editCategories.length > 0 ? editCategories : wsCategories}
                label={(c) => c.name}
                value={(c) => c.id === v.categoryId}
                onChange={(c) => setDraft((d) => d ? { ...d, categoryId: c.id } : d)}
              />
            ) : (() => {
              const cat = wsCategories.find((c) => c.id === v.categoryId);
              return <StatusBadge label={cat?.name ?? "—"} color={(cat?.color as any) || "primary"} size="sm" />;
            })()}
          </PropertyRow>

          {departments.length > 0 && (
            <PropertyRow label={t("ticketDetail.department")} control={editing && canAssign}>
              {editing && canAssign ? (
                <Select
                  options={[{ id: "", name: "—", description: "" } as Department, ...departments]}
                  label={(d) => d.name}
                  value={(d) => d.id === (v.departmentId ?? "")}
                  onChange={(d) => setDraft((prev) => prev ? { ...prev, departmentId: d.id || null } : prev)}
                />
              ) : v.departmentId ? (
                <StatusBadge label={departments.find((d) => d.id === v.departmentId)?.name ?? "—"} color="primary" size="sm" />
              ) : EMPTY}
            </PropertyRow>
          )}

          {organizations.length > 0 && (
            <PropertyRow label={t("ticketDetail.organization")} control={editing && canAssign}>
              {editing && canAssign ? (
                <Select
                  options={[{ id: "", name: "—", description: null, notes: null, domains: [], reference: null, logo: null } as Organization, ...organizations]}
                  label={(o) => o.name}
                  value={(o) => o.id === (v.organizationId ?? "")}
                  onChange={(o) => setDraft((prev) => prev ? { ...prev, organizationId: o.id || null } : prev)}
                />
              ) : v.organizationId ? (
                <StatusBadge label={organizations.find((o) => o.id === v.organizationId)?.name ?? "—"} color="primary" size="sm" />
              ) : EMPTY}
            </PropertyRow>
          )}

          {/* Tags describe the ticket like the fields above, so they sit with them instead of in a card of their own */}
          <PropertyRow label={t("ticketDetail.tags")}>
            <TagSelector
              tags={workspaceTags}
              selectedIds={v.tagIds}
              onChange={(ids) => setDraft((d) => d ? { ...d, tagIds: ids } : d)}
              disabled={!editing || !canEditTags}
            />
          </PropertyRow>

          <PropertyRow label={t("ticketDetail.source")}>
            <StatusBadge label={tEnum("source", ticket.source)} color="gray" size="sm" />
          </PropertyRow>

          {/* People close the block: badges first, avatars last, so each kind groups by shape.
              Assignee is read-only on purpose — assigning notifies people, so it is an action. */}
          {/* A customer is not shown the teams on it: with no agent to name, the row would say nobody, which is not so */}
          {(viewerIsStaff || ticket.assignees.length > 0) && (
          <PropertyRow label={t("ticketDetail.assignee")}>
            {ticket.assignees.length ? (
              <ul className="flex flex-col gap-1.5 min-w-0 w-full">
                {ticket.assignees.map((a) => (a.type === "agent" ? (
                  <li key={`agent:${a.id}`} data-card-anchor className="flex items-center gap-2 min-w-0 w-full">
                    <MemberCardTrigger userId={a.id} members={members} navigate={navigate} workspaceSlug={workspaceSlug} focusable={false} className="flex shrink-0 pr-2 -mr-2">
                      {(() => {
                        const person = getPerson ? getPerson(a.id) : members.find((m) => m.userId === a.id);
                        return <UserAvatar avatarUrl={person?.avatarUrl} userId={a.id} firstName={person?.firstName ?? a.firstName} lastName={person?.lastName ?? a.lastName} team={isTeamRole(person?.role)} size="xs" />;
                      })()}
                    </MemberCardTrigger>
                    <MemberLink userId={a.id} members={members} getMemberName={getMemberName} navigate={navigate} workspaceSlug={workspaceSlug} align="left" singleLine />
                  </li>
                ) : (
                  <li key={`team:${a.id}`} className="flex items-center gap-2 min-w-0 w-full">
                    <TeamBadge name={a.name ?? t("tickets.assigneeTeamUnknown")} />
                  </li>
                )))}
              </ul>
            ) : <span className="w-full text-left">{EMPTY}</span>}
          </PropertyRow>
          )}
          {([
            [t("ticketDetail.reportedBy"), ticket.reporterId],
            ...(ticket.registeredById ? [[t("ticketDetail.registeredBy"), ticket.registeredById] as const] : []),
            ...(ticket.resolvedById && ticket.resolvedAt ? [[t("ticketDetail.resolvedBy"), ticket.resolvedById] as const] : []),
          ] as const).map(([label, personId]) => {
            const person = personId ? (getPerson ? getPerson(personId) : members.find((m) => m.userId === personId)) : undefined;
            return (
              <PropertyRow key={label} label={label}>
                {/* People start at the same point, avatars in one column, whatever the length of each name */}
                {personId ? (
                  <div data-card-anchor className="flex items-center gap-2 min-w-0 w-full">
                    <MemberCardTrigger userId={personId} members={members} navigate={navigate} workspaceSlug={workspaceSlug} focusable={false} className="flex shrink-0 pr-2 -mr-2">
                      <UserAvatar avatarUrl={person?.avatarUrl} userId={personId} firstName={person?.firstName} lastName={person?.lastName} team={isTeamRole(person?.role)} size="xs" />
                    </MemberCardTrigger>
                    <MemberLink
                      userId={personId}
                      members={members}
                      getMemberName={getMemberName}
                      navigate={navigate}
                      workspaceSlug={workspaceSlug}
                      align="left"
                      singleLine
                    />
                  </div>
                ) : <span className="w-full text-left">{EMPTY}</span>}
              </PropertyRow>
            );
          })}
        </div>
      </Card>

      {pendingTransfer && workspaceSlug && ticketId && (
        <PendingTransferCard
          pendingTransfer={pendingTransfer}
          workspaceSlug={workspaceSlug}
          ticketId={ticketId}
          userId={userId}
          fetchTicket={fetchTicket}
          t={t}
        />
      )}

      <TicketFollowersCard
        participants={participants}
        canManageFollowers={canManageFollowers}
        canManageCollaborators={canManageCollaborators}
        currentUserId={userId}
        reporterId={ticket.reporterId}
        assigneeIds={directAgentIds(ticket)}
        workspaceSlug={workspaceSlug}
        ticketId={ticketId}
        fetchParticipants={fetchParticipants}
        t={t}
        members={members}
        getPerson={getPerson}
        navigate={navigate}
      />

      <TicketDetailsCard
        ticket={ticket}
        isTerminal={isTerminal}
        slaPolicy={slaPolicy}
        formatDate={formatDate}
        t={t}
      />

      {/* Without any value there is nothing to show: an empty box only while not editing */}
      {customFieldDefs.length > 0 && (editing && canEditCustomFields || customFieldDefs.some((d) => {
        const val = (v.customFields ?? {})[d.id];
        return val !== undefined && val !== null && val !== "";
      })) && (
        <Card className="p-4">
          <p className="text-xs text-muted font-body-bold uppercase tracking-wider mb-2">{t("customFields.title")}</p>
          {editing && canEditCustomFields ? (
            <CustomFieldsForm
              definitions={customFieldDefs}
              values={v.customFields ?? {}}
              onChange={(values) => setDraft((d) => d ? { ...d, customFields: values } : d)}
            />
          ) : (
            <CustomFieldsReadonly definitions={customFieldDefs} values={v.customFields ?? {}} />
          )}
        </Card>
      )}

    </div>
  );
}
