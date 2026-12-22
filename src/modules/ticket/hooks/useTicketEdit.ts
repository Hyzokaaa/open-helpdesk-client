import { type TicketAssigneeRef, refsOf, sameAssigneeRefs } from "../domain/ticket-assignees";
import useTranslation from "@modules/app/i18n/useTranslation";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import {
  TicketDetail,
  updateTicket,
  changeTicketStatus,
  assignTicket,
} from "../services/ticket.service";
import { listCategories, type TicketCategoryDto, type Project } from "@modules/project/services/project.service";
import { getTicketChanges, type FieldChange, type ChangeLookups } from "../domain/get-ticket-changes";
import { isSameRichText } from "../domain/normalize-rich-text";
import type { Tag } from "@modules/tag/services/tag.service";
import type { Department } from "@modules/department/services/department.service";
import type { Organization } from "@modules/organization/services/organization.service";
import type { TicketStatusDto } from "@modules/ticket-status/services/ticket-status.service";
import { statusOf, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import type { CustomFieldDefinition } from "@modules/custom-field/domain/custom-field-types";

export interface Draft {
  name: string;
  description: string;
  priority: string;
  categoryId: string | null;
  projectId: string | null;
  /** The behaviour of the status chosen. */
  status: string;
  /** The workspace status chosen. */
  statusId: string;
  /** Agents and teams it is assigned to. */
  assignees: TicketAssigneeRef[];
  tagIds: string[];
  departmentId: string | null;
  organizationId: string | null;
  customFields: Record<string, unknown>;
  discardReason?: string;
}

interface UseTicketEditOptions {
  workspaceSlug: string | undefined;
  ticketId: string | undefined;
  ticket: TicketDetail | null;
  wsCategories: TicketCategoryDto[];
  wsProjects: Project[];
  workspaceTags: Tag[];
  departments: Department[];
  organizations: Organization[];
  customFieldDefs: CustomFieldDefinition[];
  getMemberName: (id: string) => string;
  fetchTicket: (refreshActivity?: boolean) => void;
  /** The edited description, or null when the person did not change it (the stored one stays). */
  getDescriptionHtml: () => string | null;
  onDirtyChange?: (dirty: boolean) => void;
  onClose?: () => void;
  navigate: (path: string) => void;
  t: (key: any) => string;
  tEnum: (prefix: string, value: string) => string;
  initialMode?: "view" | "edit";
  /** The workspace's statuses: what the status chosen does, and its name in the summary of changes. */
  statusesById: Map<string, TicketStatusDto>;
}

export default function useTicketEdit(options: UseTicketEditOptions) {
  const {
    workspaceSlug, ticketId, ticket,
    wsCategories, wsProjects, workspaceTags, departments, organizations, customFieldDefs,
    getMemberName, fetchTicket, getDescriptionHtml,
    onDirtyChange, onClose, navigate,
    t, tEnum, initialMode = "view", statusesById,
  } = options;
  const { lang } = useTranslation();

  const [mode, setMode] = useState<"view" | "edit">(initialMode);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editCategories, setEditCategories] = useState<TicketCategoryDto[]>([]);
  const [saving, setSaving] = useState(false);
  const [showChangesModal, setShowChangesModal] = useState(false);
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [showCloseReasonModal, setShowCloseReasonModal] = useState(false);
  /** The discarded status chosen, while its reason is asked. */
  const [discardStatusId, setDiscardStatusId] = useState<string | null>(null);

  const isEditing = mode === "edit";

  const enterEdit = () => {
    if (!ticket) return;
    if (workspaceSlug && ticket.projectId) {
      listCategories(workspaceSlug, ticket.projectId, { lang }).then((cats) => {
        const inProject = cats.filter((c) => c.inProject);
        setEditCategories(inProject.length > 0 ? inProject : wsCategories);
      });
    } else {
      setEditCategories(wsCategories);
    }
    setDraft({
      name: ticket.name,
      description: ticket.description,
      priority: ticket.priority,
      categoryId: ticket.categoryId,
      projectId: ticket.projectId,
      status: ticket.status,
      statusId: ticket.statusId,
      assignees: refsOf(ticket.assignees),
      tagIds: [...ticket.tagIds],
      departmentId: ticket.departmentId,
      organizationId: ticket.organizationId,
      customFields: { ...(ticket.customFields ?? {}) },
    });
    setMode("edit");
  };

  useEffect(() => {
    if (initialMode === "edit" && ticket && !draft) enterEdit();
  }, [ticket]);

  const getChanges = (): FieldChange[] => {
    if (!ticket || !draft) return [];
    return getTicketChanges({ ...ticket, assignees: refsOf(ticket.assignees) }, draft, {
      projects: wsProjects,
      categories: wsCategories,
      tags: workspaceTags,
      departments,
      organizations,
      customFieldDefs,
      getMemberName,
      t: t as (key: string) => string,
      tEnum,
      statusLabel: (s) => statusLabelOf(s),
    });
  };

  // The description editor only reaches the draft on save, so what was typed there counts too
  const isDirty = () => getChanges().length > 0 || getDescriptionHtml() !== null;

  /** Unsaved edits that closing would lose. */
  const hasUnsavedChanges = () => mode === "edit" && !!draft && isDirty();

  const openDiscardModal = () => setShowDiscardModal(true);

  const cancelEdit = () => {
    if (isDirty()) {
      setShowDiscardModal(true);
      return;
    }
    setDraft(null);
    setMode("view");
  };

  const confirmDiscard = () => {
    setShowDiscardModal(false);
    setDraft(null);
    setMode("view");
  };

  const requestSave = () => {
    if (draft) {
      const html = getDescriptionHtml();
      if (html !== null) {
        setDraft((d) => d ? { ...d, description: html } : d);
        draft.description = html;
      }
    }
    const changes = getChanges();
    if (changes.length === 0) {
      setDraft(null);
      setMode("view");
      return;
    }
    setShowChangesModal(true);
  };

  const handleSave = async () => {
    if (!workspaceSlug || !ticketId || !ticket || !draft) return;
    setSaving(true);
    try {
      const updates: Partial<{ name: string; description: string; priority: string; categoryId: string | null; projectId: string | null; tagIds: string[]; departmentId: string | null; organizationId: string | null; customFields: Record<string, unknown> }> = {};
      if (draft.name !== ticket.name) updates.name = draft.name;
      if (!isSameRichText(draft.description, ticket.description)) updates.description = draft.description;
      if (draft.priority !== ticket.priority) updates.priority = draft.priority;
      if (draft.categoryId !== ticket.categoryId) updates.categoryId = draft.categoryId;
      if (draft.projectId !== ticket.projectId) updates.projectId = draft.projectId;
      if (JSON.stringify(draft.tagIds) !== JSON.stringify(ticket.tagIds)) updates.tagIds = draft.tagIds;
      if (draft.departmentId !== ticket.departmentId) updates.departmentId = draft.departmentId;
      if (draft.organizationId !== ticket.organizationId) updates.organizationId = draft.organizationId;
      if (JSON.stringify(draft.customFields) !== JSON.stringify(ticket.customFields ?? {})) updates.customFields = draft.customFields;

      if (Object.keys(updates).length > 0) {
        await updateTicket(workspaceSlug, ticketId, updates);
      }

      if (draft.statusId !== ticket.statusId) {
        await changeTicketStatus(workspaceSlug, ticketId, { statusId: draft.statusId }, draft.discardReason);
      }

      if (!sameAssigneeRefs(draft.assignees, refsOf(ticket.assignees))) {
        await assignTicket(workspaceSlug, ticketId, draft.assignees);
      }

      fetchTicket(true);
      setMode("view");
      setDraft(null);
      toast.success(t("ticketDetail.updated"));
      onDirtyChange?.(true);
    } catch (err) {
      if (!(err as HttpResponseError)?.handled) toast.error(t("ticketDetail.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const statusLabelOf = (s: { status: string; statusId?: string }) =>
    ticketStatusLabel(statusOf(s, statusesById), t as (key: string) => string, lang);

  /** A discarded status asks why first; the draft takes it with the reason. */
  const handleDraftStatusChange = (statusId: string) => {
    const status = statusesById.get(statusId);
    if (!status) return;
    if (status.behaviour === "discarded") {
      setDiscardStatusId(statusId);
      setShowCloseReasonModal(true);
      return;
    }
    setDraft((d) => d ? { ...d, status: status.behaviour, statusId, discardReason: undefined } : d);
  };

  const confirmDiscardReason = (reason: string) => {
    setShowCloseReasonModal(false);
    const statusId = discardStatusId;
    setDiscardStatusId(null);
    if (statusId) setDraft((d) => d ? { ...d, status: "discarded", statusId, discardReason: reason } : d);
  };

  const closeDiscardModal = () => setShowDiscardModal(false);

  return {
    mode,
    draft, setDraft,
    editCategories, setEditCategories,
    saving,
    isEditing,
    showChangesModal, setShowChangesModal,
    showDiscardModal, closeDiscardModal,
    showCloseReasonModal, setShowCloseReasonModal, confirmDiscardReason,
    enterEdit,
    cancelEdit,
    confirmDiscard,
    requestSave,
    handleSave,
    handleDraftStatusChange,
    getChanges,
    isDirty,
    hasUnsavedChanges,
    openDiscardModal,
  };
}
