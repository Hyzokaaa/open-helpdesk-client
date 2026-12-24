import useTranslation from "@modules/app/i18n/useTranslation";
import { collectTicketPeople, findPerson } from "../domain/ticket-people";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  TicketDetail,
  PendingTransfer,
  TicketParticipant,
  getTicket,
  getPendingTransfer,
  listParticipants,
} from "../services/ticket.service";
import {
  CommentItem,
  listComments,
} from "@modules/comment/services/comment.service";
import {
  TicketAttachment,
  listTicketAttachments,
  uploadToTicket,
} from "@modules/attachment/services/attachment.service";
import {
  SlaPolicy,
  getSlaPolicy,
} from "@modules/workspace/services/workspace.service";
import { Tag, listTags } from "@modules/tag/services/tag.service";
import { Department, listDepartments } from "@modules/department/services/department.service";
import { Organization, listOrganizations } from "@modules/organization/services/organization.service";
import { CannedResponse, listCannedResponses } from "@modules/canned-response/services/canned-response.service";
import { CustomFieldDefinition } from "@modules/custom-field/domain/custom-field-types";
import { listCustomFields } from "@modules/custom-field/services/custom-field.service";
import { listCategories, listProjects, type TicketCategoryDto, type Project } from "@modules/project/services/project.service";
import useWebSocket from "@modules/shared/hooks/useWebSocket";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { hasFeature } from "@modules/workspace/domain/workspace-features";
import { useMembershipChanged } from "@modules/workspace/domain/membership-events";
import type { PersonCard } from "@modules/shared/domain/person-summary";
import type { CardMember } from "../components/MemberLink";
import { P } from "@modules/workspace/domain/permissions";

interface UseTicketDetailOptions {
  workspaceSlug: string | undefined;
  ticketId: string | undefined;
  t: (key: any) => string;
}

export default function useTicketDetail({ workspaceSlug, ticketId, t }: UseTicketDetailOptions) {
  // The reader's language, for the categories' names
  const { lang } = useTranslation();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [pendingTransfer, setPendingTransfer] = useState<PendingTransfer | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [attachments, setAttachments] = useState<TicketAttachment[]>([]);
  const [participants, setParticipants] = useState<TicketParticipant[]>([]);
  // The authors and the mentioned of the comments, as the comments page brings them
  const [commentPeople, setCommentPeople] = useState<Record<string, PersonCard>>({});
  const [workspaceTags, setWorkspaceTags] = useState<Tag[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [cannedResponses, setCannedResponses] = useState<CannedResponse[]>([]);
  const [customFieldDefs, setCustomFieldDefs] = useState<CustomFieldDefinition[]>([]);
  const [wsCategories, setWsCategories] = useState<TicketCategoryDto[]>([]);
  const [wsProjects, setWsProjects] = useState<Project[]>([]);
  const [slaPolicy, setSlaPolicy] = useState<SlaPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  /** Why the ticket could not be shown: gone (missing, deleted or out of reach) or the request failed. */
  const [loadError, setLoadError] = useState<"not-found" | "failed" | null>(null);
  const [activityKey, setActivityKey] = useState(0);

  const { can, role, unavailableFeatures, loading: permLoading } = usePermissions(workspaceSlug);

  const fetchTicket = (refreshActivity = false) => {
    if (!workspaceSlug || !ticketId) return;
    getTicket(workspaceSlug, ticketId)
      .then((data) => {
        setTicket(data);
        setLoadError(null);
        if (refreshActivity) setActivityKey((k) => k + 1);
        getPendingTransfer(workspaceSlug, ticketId).then(setPendingTransfer).catch(() => setPendingTransfer(null));
      })
      .catch((err) => {
        const status = (err as { status?: number } | null)?.status;
        // A refresh that fails keeps the ticket on screen; only a first load shows the error state
        if (status === 404 || status === 403) setLoadError("not-found");
        else setLoadError((current) => current ?? "failed");
        toast.error(t(status === 404 || status === 403 ? "ticketDetail.notFound" : "ticketDetail.loadError"));
      })
      .finally(() => setLoading(false));
  };

  const fetchComments = () => {
    if (!workspaceSlug || !ticketId) return;
    listComments(workspaceSlug, ticketId).then((res) => { setComments(res.items); setCommentPeople(res.people ?? {}); }).catch(() => {});
  };

  const fetchAttachments = () => {
    if (!workspaceSlug || !ticketId) return;
    listTicketAttachments(workspaceSlug, ticketId).then(setAttachments).catch(() => {});
  };

  const fetchParticipants = () => {
    if (!workspaceSlug || !ticketId) return;
    listParticipants(workspaceSlug, ticketId).then(setParticipants).catch(() => {});
  };

  useEffect(() => {
    fetchTicket();
    fetchComments();
    fetchAttachments();
    fetchParticipants();
  }, [workspaceSlug, ticketId]);

  // A system admin joining the workspace now shows up with their card and as a mention
  useMembershipChanged(workspaceSlug, () => {
    if (!workspaceSlug) return;
    fetchTicket();
    fetchComments();
    fetchParticipants();
  });

  // Only the lists this member may read: a refused request is recorded as a denied access.
  // Customers get their ticket's names from the ticket itself.
  useEffect(() => {
    if (!workspaceSlug || permLoading) return;
    if (can(P.TAG_VIEW)) listTags(workspaceSlug).then(setWorkspaceTags).catch(() => {});
    if (can(P.DEPARTMENT_VIEW)) listDepartments(workspaceSlug).then(setDepartments).catch(() => {});
    if (can(P.ORGANIZATION_VIEW)) listOrganizations(workspaceSlug).then(setOrganizations).catch(() => {});
    listCustomFields(workspaceSlug).then(setCustomFieldDefs).catch(() => {});
    listCategories(workspaceSlug, undefined, { lang }).then(setWsCategories).catch(() => {});
    if (can(P.PROJECT_VIEW)) listProjects(workspaceSlug).then(setWsProjects).catch(() => {});
    // Not measured in a workspace without the SLA: its times show no targets
    if (can(P.SLA_VIEW) && hasFeature(unavailableFeatures, "sla")) {
      // Like the lists above: without it the times show no targets, the ticket itself is unaffected
      getSlaPolicy(workspaceSlug, { silent: true }).then((r) => setSlaPolicy(r.slaPolicy)).catch(() => {});
    }
  }, [workspaceSlug, permLoading]);

  useEffect(() => {
    if (workspaceSlug && can(P.CANNED_RESPONSE_VIEW)) {
      listCannedResponses(workspaceSlug, { silent: true }).then(setCannedResponses).catch(() => {});
    }
  }, [workspaceSlug, can(P.CANNED_RESPONSE_VIEW)]);

  useWebSocket(workspaceSlug, {
    "ticket.statusChanged": (data) => {
      if (data.ticketId === ticketId) fetchTicket(true);
    },
    "ticket.assigned": (data) => {
      if (data.ticketId === ticketId) fetchTicket(true);
    },
    "comment.created": (data) => {
      if (data.ticketId === ticketId) {
        fetchComments();
        fetchTicket(true);
      }
    },
  });

  const handleDroppedFiles = useCallback(
    async (newFiles: File[]) => {
      if (!workspaceSlug || !ticketId) return;
      for (const file of newFiles) {
        try {
          await uploadToTicket(workspaceSlug, ticketId, file);
        } catch {
          toast.error(`${t("ticketDetail.uploadError")} ${file.name}`);
        }
      }
      fetchAttachments();
      toast.info(`${newFiles.length} ${t("ticketDetail.filesUploaded")}`);
    },
    [workspaceSlug, ticketId],
  );

  // The people of the ticket with their card, as the ticket, its comments and its followers bring them.
  // Whoever may not see the members gets no cards, as before: only the names below.
  const canSeeMembers = !permLoading && can(P.WORKSPACE_MEMBERS_VIEW);
  const members = useMemo<CardMember[]>(() => {
    if (!canSeeMembers) return [];
    const cards = new Map<string, CardMember>();
    for (const p of participants) {
      if (p.workspaceRole) cards.set(p.userId, { userId: p.userId, firstName: p.firstName, lastName: p.lastName, email: p.email, role: p.workspaceRole, avatarUrl: p.avatarUrl ?? null });
    }
    for (const p of [...Object.values(commentPeople), ...Object.values(ticket?.people ?? {})]) cards.set(p.userId, p);
    return [...cards.values()];
  }, [canSeeMembers, participants, commentPeople, ticket?.people]);
  // The ticket and its comments carry the names of the people involved, also of those who left
  const people = useMemo(() => collectTicketPeople({ ticket, comments }), [ticket, comments]);
  const getPerson = (userId: string) => findPerson(userId, members, people);

  const getMemberName = (userId: string) => {
    const p = getPerson(userId);
    return p ? `${p.firstName} ${p.lastName}` : userId;
  };

  return {
    ticket, setTicket,
    pendingTransfer,
    comments, setComments,
    attachments,
    participants,
    members,
    workspaceTags,
    departments,
    organizations,
    cannedResponses,
    customFieldDefs,
    wsCategories,
    wsProjects,
    slaPolicy,
    loading,
    loadError,
    activityKey, setActivityKey,
    can,
    /** Your role in the workspace: the team writes internal notes, a customer never. */
    role,
    fetchTicket,
    fetchComments,
    fetchAttachments,
    fetchParticipants,
    handleDroppedFiles,
    getMemberName,
    getPerson,
  };
}
