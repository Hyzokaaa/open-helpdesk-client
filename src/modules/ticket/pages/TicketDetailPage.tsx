import { useState, useRef, useMemo, useCallback } from "react";
import { Link, useParams, useNavigate, useLocation } from "react-router";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import MiniEditor, { MiniEditorRef } from "@modules/app/modules/ui/components/MiniEditor/MiniEditor";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import CommentInput from "@modules/comment/components/CommentInput";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import { useSheetCloseGuard } from "@modules/app/modules/ui/components/Sheet/sheet-close-guard";
import Lightbox from "@modules/app/modules/ui/components/Lightbox/Lightbox";
import useExtensions from "@modules/app/extensions/useExtensions";
import useUser from "@modules/user/hooks/useUser";
import { ticketMentionIds } from "@modules/comment/domain/mention-candidates";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import { P } from "@modules/workspace/domain/permissions";
import {
  changeTicketStatus,
  transferTicket,
  assignTicket,
  pickupTicket,
  deleteTicket,
  getDescriptionQuotedText,
} from "../services/ticket.service";
import {
  createComment,
  editComment,
  getCommentQuotedText,
} from "@modules/comment/services/comment.service";
import QuotedEmailText from "../components/QuotedEmailText";
import VersionHistoryModal from "@modules/shared/components/VersionHistoryModal";
import {
  deleteAttachment,
  stageUpload,
  type TicketAttachment,
} from "@modules/attachment/services/attachment.service";
import DropZone from "@modules/app/modules/ui/components/DropZone/DropZone";
import CollapsibleSection from "@modules/app/modules/ui/components/CollapsibleSection/CollapsibleSection";
import AttachmentList, { isImage, isVideo } from "@modules/attachment/components/AttachmentList";
import { groupAttachments, isAddedLater } from "@modules/attachment/domain/group-attachments";
import useTranslation from "@modules/app/i18n/useTranslation";
import useConfig from "@modules/app/hooks/useConfig";
import { improveText, translateText, saveAiCache, clearAiCache, AI_TEXT_MAX_LENGTH } from "@modules/ai/services/ai.service";
import TicketTimeline from "../components/TicketTimeline";
import { MemberCardTrigger } from "../components/MemberLink";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import TicketMemberPickerModal from "../components/TicketMemberPickerModal";
import TicketStatusModal from "../components/TicketStatusModal";
import { PICKUP_STATUSES } from "../domain/ticket-enums";
import { useTicketStatuses } from "@modules/ticket-status/hooks/useTicketStatuses";
import { defaultStatusOf, statusesFor, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import { canDiscardFromQueue, canMoveTicketStatus } from "../domain/can-move-ticket-status";
import TicketReviewChangesModal from "../components/TicketReviewChangesModal";
import TicketDiscardReasonModal from "../components/TicketDiscardReasonModal";
import TicketDetailHeader from "../components/TicketDetailHeader";
import ReopenTicketModal from "../components/ReopenTicketModal";
import TicketResolutionBanner from "../components/TicketResolutionBanner";
import { canReopenTicket, repliedAfterResolving, statusesFrom } from "../domain/ticket-reopen";
import { reopenTicket } from "../services/ticket.service";
import TicketDetailSidebar from "../components/TicketDetailSidebar";
import useVersionHistory from "../hooks/useVersionHistory";
import useTicketDetail from "../hooks/useTicketDetail";
import useTicketEdit from "../hooks/useTicketEdit";
import { renderMentions } from "../domain/render-mentions";
import { sanitizeHtml } from "@modules/app/security/sanitize-html";
import { isSameRichText } from "../domain/normalize-rich-text";
import { customerNoticesOriginText, replyNotEmailedReason } from "@modules/shared/domain/customer-notices";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
interface Props {
  workspaceSlugProp?: string;
  ticketIdProp?: string;
  onClose?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  initialMode?: "view" | "edit";
}

export default function TicketDetailPage({ workspaceSlugProp, ticketIdProp, onClose, onDirtyChange, initialMode = "view" }: Props = {}) {
  const params = useParams();
  const routeSlug = useWorkspaceSlug();
  const workspaceSlug = workspaceSlugProp || routeSlug;
  const ticketStatuses = useTicketStatuses(workspaceSlug);
  const ticketId = ticketIdProp || params.ticketId;
  const { user } = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  // On its own page, "Edit" in the list (when tickets open as a page) arrives in the navigation state
  const startMode: "view" | "edit" = !ticketIdProp && (location.state as { ticketMode?: string } | null)?.ticketMode === "edit" ? "edit" : initialMode;
  const { t, tEnum, lang } = useTranslation();
  const { isPlanLimitError, handlePlanLimitError } = useExtensions();
  const { aiEnabled } = useConfig();
  const formatDate = useFormatDate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const descriptionEditorRef = useRef<MiniEditorRef>(null);
  const commentEditorRef = useRef<MiniEditorRef>(null);

  const {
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
    slaLocked,
    loading,
    activityKey, setActivityKey,
    can,
    fetchTicket,
    fetchComments,
    fetchAttachments,
    fetchParticipants,
    handleDroppedFiles,
    getMemberName,
    getPerson,
  } = useTicketDetail({ workspaceSlug, ticketId, isPlanLimitError, t });

  const {
    mode, draft, setDraft,
    editCategories, setEditCategories,
    saving, isEditing,
    showChangesModal, setShowChangesModal,
    showDiscardModal, closeDiscardModal,
    showCloseReasonModal, setShowCloseReasonModal, confirmDiscardReason,
    enterEdit, cancelEdit, confirmDiscard, requestSave,
    handleSave, handleDraftStatusChange, getChanges,
    hasUnsavedChanges, openDiscardModal,
  } = useTicketEdit({
    workspaceSlug, ticketId, ticket,
    wsCategories, wsProjects, workspaceTags, departments, organizations, customFieldDefs,
    getMemberName, fetchTicket,
    statusesById: ticketStatuses.byId,
    // Only what the person typed counts: an untouched description keeps the stored HTML
    getDescriptionHtml: () => {
      const editor = descriptionEditorRef.current;
      return editor && editor.isModified() ? editor.getHTML() : null;
    },
    onDirtyChange, onClose, navigate, handlePlanLimitError, t, tEnum, initialMode: startMode,
  });

  // Closing the ticket (its X, or the sheet's X, a click outside or Escape) while edits are
  // unsaved asks first, like Cancel does; discarding then closes it.
  // What to do once unsaved edits are discarded: close the panel, or open the ticket's page
  const afterDiscard = useRef<(() => void) | null>(null);
  const holdClose = useRef<() => boolean>(() => false);
  holdClose.current = () => {
    if (!hasUnsavedChanges()) return false;
    afterDiscard.current = () => onClose?.();
    openDiscardModal();
    return true;
  };
  useSheetCloseGuard(useCallback(() => holdClose.current(), []));
  const requestClose = () => {
    if (!holdClose.current()) onClose?.();
  };

  // From the panel, the same ticket on its own page: unsaved edits ask first, as closing does
  const fullPagePath = workspacePath(workspaceSlug, `tickets/${ticketId}`);
  const openFullPage = () => {
    const go = () => navigate(fullPagePath);
    if (!hasUnsavedChanges()) return go();
    afterDiscard.current = go;
    openDiscardModal();
  };

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [statusModalValue, setStatusModalValue] = useState<string | null>(null);
  const [pickupStatus, setPickupStatus] = useState<string | null>(null);
  /** The discarded status chosen in the status modal, while the reason is asked; left out, the default one. */
  const [discardStatusId, setDiscardStatusId] = useState<string | undefined>(undefined);
  const [askDiscardReason, setAskDiscardReason] = useState(false);
  const [showReopen, setShowReopen] = useState(false);
  const [aiProcessing, setAiProcessing] = useState<string | null>(null);
  // AI results for members who cannot write the ticket's AI cache (it needs ticket.edit.description);
  // null marks a server-cached entry dismissed locally
  const [localAiResults, setLocalAiResults] = useState<Record<string, { source: string; result: string } | null>>({});
  const [sendingComment, setSendingComment] = useState(false);
  const [detailTab, setDetailTab] = useState<"details" | "activity">("details");
  const [lightbox, setLightbox] = useState<{ src: string; type: "image" | "video" } | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentContent, setEditingCommentContent] = useState("");
  const [savingComment, setSavingComment] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    confirmLabel?: string;
    danger?: boolean;
  } | null>(null);

  const isCreator = ticket?.reporterId === user?.id;
  const isTerminal = ticket?.status === "discarded" || ticket?.status === "resolved";
  const isReadonly = ticket?.accessLevel === "readonly";
  // Agents only move tickets assigned to them; an open one goes through pickup instead.
  const canMoveStatus = !!ticket && canMoveTicketStatus(ticket, user?.id, can);

  const canChangeStatus = isEditing && !isReadonly && canMoveStatus && (isTerminal ? can(P.TICKET_CHANGE_STATUS_DISCARDED) : can(P.TICKET_CHANGE_STATUS));
  const canEditFields = isEditing && !isReadonly && (isTerminal ? can(P.TICKET_EDIT_DISCARDED) : can(P.TICKET_EDIT_DESCRIPTION));
  const canEditName = isEditing && !isReadonly && can(P.TICKET_EDIT_NAME);
  const canAssign = isEditing && !isReadonly && can(P.TICKET_ASSIGN);
  // Followers change at once, like the menu actions, so they do not wait for edit mode
  const canManageFollowers = !isReadonly && can(P.TICKET_PARTICIPANTS_MANAGE);
  const canEditTags = isEditing && !isReadonly && (isTerminal ? can(P.TICKET_EDIT_DISCARDED) : can(P.TICKET_EDIT_TAGS));
  const canEditCustomFields = isEditing && !isReadonly && can(P.TICKET_EDIT_DESCRIPTION);

  // Menu actions take effect immediately, so they must not depend on being in edit mode.
  const canTransfer = !isReadonly && can(P.TICKET_TRANSFER) && !can(P.TICKET_ASSIGN) && ticket && (ticket.assigneeId === user?.id || ticket.reporterId === user?.id);
  const canDelete = !isReadonly && can(P.TICKET_DELETE);
  const canAssignAction = !isReadonly && can(P.TICKET_ASSIGN) && !isTerminal;
  // Who cannot assign may still let go of their own ticket, back to the queue
  const canRelease = !isReadonly && !can(P.TICKET_ASSIGN) && !isTerminal && !!ticket && !!user && ticket.assigneeId === user.id;
  const canPickup = !isReadonly && can(P.TICKET_PICKUP) && ticket?.status === "open";
  const canReopen = !isReadonly && !!ticket && canReopenTicket(ticket, can);
  const canDiscard = !isReadonly && !!ticket && canDiscardFromQueue(ticket, user?.id, can);
  const canChangeStatusAction = !isReadonly && canMoveStatus && (isTerminal ? can(P.TICKET_CHANGE_STATUS_DISCARDED) : can(P.TICKET_CHANGE_STATUS));
  // "Send as": open work only, never discarded (it asks why) nor the status it has; the queue
  // only for who can send it back there, as on the board
  const sendAsStatuses = !ticket || isReadonly || isTerminal || !canMoveStatus || !can(P.TICKET_CHANGE_STATUS)
    ? []
    : statusesFor(ticketStatuses.statuses, can(P.TICKET_ASSIGN) ? ["open", "pending", "in-progress", "waiting", "resolved"] : ["pending", "in-progress", "waiting", "resolved"])
      .filter((s) => s.id !== ticket.statusId);
  const canSwitchToEdit = !isReadonly && mode === "view" && (
    can(P.TICKET_EDIT_DESCRIPTION) || can(P.TICKET_EDIT_NAME) || can(P.TICKET_ASSIGN)
  );

  // The ticket's customer emails are for the team (whoever may edit tickets), never for its customers
  const showCustomerNotices = !isReadonly && can(P.TICKET_EDIT_DESCRIPTION);
  // The same permission the server asks for to change them: a closed ticket needs the one for closed tickets
  const canEditCustomerNotices = !isReadonly && (isTerminal ? can(P.TICKET_EDIT_DISCARDED) : can(P.TICKET_EDIT_DESCRIPTION));

  // Why the reply box says a reply will not be emailed: the ticket's customer emails first, then the reporter's own flag.
  // The first line says what happens; the second, when the server says, where it was last set (a past fact)
  const replyMuted = showCustomerNotices ? replyNotEmailedReason(ticket?.customerNotices) : null;
  const replyNotice = replyMuted
    ? t("ticketDetail.replyNotEmailed")
    : ticket?.reporterEmailsDisabled ? t("ticketDetail.reporterNoEmails") : null;
  const replyNoticeDetail = replyMuted ? customerNoticesOriginText(replyMuted.setBy, t) : null;

  const { historyModal, historyItems, openHistory, closeHistory } = useVersionHistory(workspaceSlug, ticketId, getMemberName);

  const handleDelete = () => {
    setConfirmAction({
      title: t("ticketDetail.deleteTitle"),
      message: t("ticketDetail.deleteMessage"),
      onConfirm: async () => {
        if (!workspaceSlug || !ticketId) return;
        try {
          await deleteTicket(workspaceSlug, ticketId);
          toast.success(t("ticketDetail.ticketDeleted"));
          if (onClose) onClose();
          else navigate(workspacePath(workspaceSlug, `tickets`));
        } catch {
          toast.error(t("ticketDetail.deleteTicketError"));
        } finally {
          setConfirmAction(null);
        }
      },
    });
  };

  // Resolves to false when the comment was not saved, so the box keeps the text and the files
  const handleAddComment = async (content: string, uploadTokens: string[]): Promise<boolean> => {
    if (!workspaceSlug || !ticketId) return false;
    setSendingComment(true);
    try {
      await createComment(workspaceSlug, ticketId, content, uploadTokens);
      fetchComments();
      fetchParticipants();
      if (uploadTokens.length > 0) fetchAttachments();
      setActivityKey((k) => k + 1);
      return true;
    } catch (err) {
      handlePlanLimitError(err, t("ticketDetail.commentError"));
      return false;
    } finally {
      setSendingComment(false);
    }
  };

  /** Sends the comment as a status: the server refuses both or does both, the comment first. */
  const handleAddCommentAs = async (content: string, uploadTokens: string[], statusId: string): Promise<boolean> => {
    if (!workspaceSlug || !ticketId) return false;
    const status = ticketStatuses.byId.get(statusId);
    setSendingComment(true);
    try {
      const sent = await createComment(workspaceSlug, ticketId, content, uploadTokens, statusId);
      if (sent.statusError) toast.warning(t("ticketDetail.sentAsNotChanged"));
      else toast.success(t("ticketDetail.sentAs").replace("{status}", status ? ticketStatusLabel(status, t as (key: string) => string, lang) : ""));
      fetchTicket();
      fetchComments();
      fetchParticipants();
      if (uploadTokens.length > 0) fetchAttachments();
      setActivityKey((k) => k + 1);
      return true;
    } catch (err) {
      // Refused, nothing was saved: the text stays in the box
      handlePlanLimitError(err, t("ticketDetail.sendAsError"));
      return false;
    } finally {
      setSendingComment(false);
    }
  };

  const openAttachment = (a: TicketAttachment) => {
    if (isImage(a.mimeType) || isVideo(a.mimeType)) {
      setLightbox({ src: a.downloadUrl, type: isImage(a.mimeType) ? "image" : "video" });
    } else {
      window.open(a.downloadUrl, "_blank", "noopener");
    }
  };

  const handleDeleteAttachment = (attachmentId: string) => {
    setConfirmAction({
      title: t("ticketDetail.deleteAttachmentTitle"),
      message: t("ticketDetail.deleteAttachmentMessage"),
      onConfirm: async () => {
        try {
          await deleteAttachment(attachmentId);
          fetchAttachments();
          toast.success(t("ticketDetail.attachmentDeleted"));
        } catch {
          toast.error(t("ticketDetail.attachmentDeleteError"));
        } finally {
          setConfirmAction(null);
        }
      },
    });
  };

  // A file added to the ticket itself, for instance one forgotten when it was created
  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (files.length > 0) handleDroppedFiles(files);
  };

  const mentionIds = useMemo(() => ticketMentionIds({
    assigneeId: ticket?.assigneeId,
    reporterId: ticket?.reporterId,
    followerIds: participants.map((p) => p.userId),
    commentAuthorIds: comments.flatMap((c) => (c.authorId ? [c.authorId] : [])),
    selfId: user?.id,
  }), [ticket?.assigneeId, ticket?.reporterId, participants, comments, user?.id]);

  const groupedAttachments = useMemo(
    () => groupAttachments(attachments, comments.map((c) => c.id)),
    [attachments, comments],
  );

  const handleEditComment = async (commentId: string) => {
    if (!workspaceSlug || !ticketId) return;
    const editor = commentEditorRef.current;
    const content = editor?.getHTML() || editingCommentContent;

    // Saving an untouched comment would add a version history entry for nothing. The editor
    // rewrites the HTML it loads, so "untouched" is what it reports, not a text comparison.
    const original = comments.find((c) => c.id === commentId)?.content;
    if ((editor && !editor.isModified()) || isSameRichText(content, original)) {
      setEditingCommentId(null);
      setEditingCommentContent("");
      return;
    }

    setSavingComment(true);
    try {
      const updated = await editComment(workspaceSlug, ticketId, commentId, content);
      setComments((prev) => prev.map((c) => c.id === commentId ? { ...c, content: updated.content, editedAt: updated.editedAt } : c));
      setEditingCommentId(null);
      setEditingCommentContent("");
      toast.success(t("common.save"));
    } catch {
      toast.error(t("common.saveError"));
    } finally {
      setSavingComment(false);
    }
  };


  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner width={24} />
      </div>
    );
  }

  if (!ticket) return null;

  // Files of the ticket itself: those it came with, and those added later (marked with who and when).
  // Shown while editing too, so a file can be added without leaving the edit
  const descriptionFiles = (() => {
    const files = (
      <>
        <AttachmentList
          attachments={groupedAttachments.ticket}
          onOpen={openAttachment}
          onDelete={(a) => handleDeleteAttachment(a.id)}
          showUploader={(a) => isAddedLater(a, ticket.createdAt)}
        />
        {can(P.ATTACHMENT_UPLOAD) && (
          <>
            <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleUpload} />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-2 inline-flex items-center gap-1 text-exs text-muted hover:text-primary cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="m18.375 12.739-7.693 7.693a4.5 4.5 0 0 1-6.364-6.364l10.94-10.94A3 3 0 1 1 19.5 7.372L8.552 18.32m.009-.01-.01.01m5.699-9.941-7.81 7.81a1.5 1.5 0 0 0 2.112 2.13" />
              </svg>
              {t("attachments.addFile")}
            </button>
          </>
        )}
      </>
    );
    return can(P.ATTACHMENT_UPLOAD) ? (
      <DropZone bare capturePaste={false} onFiles={handleDroppedFiles} dropHint={t("drop.hint")}>{files}</DropZone>
    ) : files;
  })();

  // On its own page the header heads the left column, so the side cards start level with the title (the design's layout);
  // in the side panel of the list it spans the panel, where it also holds the close button
  const header = (
    <>
      <TicketDetailHeader
        ticket={ticket}
        draft={draft}
        setDraft={setDraft}
        isEditing={isEditing}
        embedded={!!ticketIdProp}
        canSwitchToEdit={canSwitchToEdit}
        canEditName={canEditName}
        saving={saving}
        canChangeStatusAction={canChangeStatusAction}
        canAssignAction={canAssignAction}
        canPickup={!!canPickup}
        canDiscard={canDiscard}
        canTransfer={canTransfer && !pendingTransfer}
        canDelete={canDelete}
        canReopen={canReopen}
        onReopen={() => setShowReopen(true)}
        enterEdit={enterEdit}
        cancelEdit={cancelEdit}
        requestSave={requestSave}
        onChangeStatus={() => setStatusModalValue(ticket.statusId)}
        onAssign={() => setShowAssignModal(true)}
        onPickup={() => setPickupStatus(defaultStatusOf(ticketStatuses.statuses, PICKUP_STATUSES[0])?.id ?? "")}
        onDiscard={() => { setDiscardStatusId(undefined); setAskDiscardReason(true); }}
        onTransfer={() => setShowTransferModal(true)}
        canRelease={canRelease}
        onRelease={() => setConfirmAction({
          title: t("ticketDetail.releaseTitle"),
          message: t("ticketDetail.releaseMessage"),
          confirmLabel: t("ticketDetail.release"),
          danger: false,
          onConfirm: async () => {
            setConfirmAction(null);
            if (!workspaceSlug || !ticketId) return;
            try {
              await assignTicket(workspaceSlug, ticketId, null);
              toast.success(t("ticketDetail.released"));
              fetchTicket(true);
            } catch { toast.error(t("ticketDetail.actionError")); }
          },
        })}
        onDelete={handleDelete}
        onClose={onClose ? requestClose : undefined}
        fullPageHref={ticketIdProp ? fullPagePath : undefined}
        onFullPage={ticketIdProp ? openFullPage : undefined}
        workspaceSlug={workspaceSlug}
        showCustomerNotices={showCustomerNotices}
        canEditCustomerNotices={canEditCustomerNotices}
        onCustomerNoticesChanged={(customerNotices) => {
          setTicket((current) => (current ? { ...current, customerNotices } : current));
          setActivityKey((k) => k + 1);
        }}
        t={t}
      />

      {/* Written to a closed ticket after its window: the one it follows up, a click away */}
      {ticket.followUpOf && workspaceSlug && (
        <p className="text-xs text-muted mb-2">
          {t("ticketClosed.followUpOf")}{" "}
          <Link to={workspacePath(workspaceSlug, `tickets/${ticket.followUpOf.id}`)} className="text-primary hover:underline font-body-medium">
            {ticket.followUpOf.reference} · {ticket.followUpOf.name}
          </Link>
        </p>
      )}

      <TicketResolutionBanner
        ticket={ticket}
        nameOf={(id) => (id ? getMemberName(id) : null)}
        repliedAfterResolving={repliedAfterResolving(ticket, comments)}
        onReopen={canReopen ? () => setShowReopen(true) : undefined}
      />
    </>
  );

  return (
    <div className="w-full">

      {lightbox && (
        <Lightbox
          src={lightbox.src}
          type={lightbox.type}
          onClose={() => setLightbox(null)}
        />
      )}

      {confirmAction && (
        <ConfirmModal
          title={confirmAction.title}
          message={confirmAction.message}
          confirmLabel={confirmAction.confirmLabel ?? t("ticketDetail.deleteConfirm")}
          danger={confirmAction.danger ?? true}
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {showDiscardModal && (
        <ConfirmModal
          title={t("ticketDetail.discardChangesTitle")}
          message={t("ticketDetail.discardChangesMessage")}
          confirmLabel={t("ticketDetail.discardChangesConfirm")}
          danger
          onConfirm={() => {
            confirmDiscard();
            const then = afterDiscard.current;
            afterDiscard.current = null;
            then?.();
          }}
          onCancel={() => {
            afterDiscard.current = null;
            closeDiscardModal();
          }}
        />
      )}

      {showTransferModal && workspaceSlug && ticketId && (
        <TicketMemberPickerModal
          mode="transfer"
          workspaceSlug={workspaceSlug!}
          currentUserId={user?.id ?? ""}
          t={t}
          onClose={() => setShowTransferModal(false)}
          onSubmit={async (targetUserId) => {
            try {
              if (!targetUserId) return;
              await transferTicket(workspaceSlug, ticketId, targetUserId);
              toast.success(t("tickets.transferred"));
              fetchTicket(true);
            } catch { toast.error(t("ticketDetail.actionError")); }
            setShowTransferModal(false);
          }}
        />
      )}

      {showAssignModal && workspaceSlug && ticketId && (
        <TicketMemberPickerModal
          mode="assign"
          workspaceSlug={workspaceSlug!}
          currentUserId={user?.id ?? ""}
          initialTarget={ticket.assignee ? { userId: ticket.assignee.id, firstName: ticket.assignee.firstName, lastName: ticket.assignee.lastName } : null}
          allowUnassign={!!ticket.assigneeId}
          t={t}
          onClose={() => setShowAssignModal(false)}
          onSubmit={async (targetUserId) => {
            try {
              await assignTicket(workspaceSlug, ticketId, targetUserId);
              toast.success(t(targetUserId ? "tickets.assigned" : "ticketDetail.released"));
              fetchTicket(true);
            } catch { toast.error(t("ticketDetail.actionError")); }
            setShowAssignModal(false);
          }}
        />
      )}

      {statusModalValue !== null && workspaceSlug && ticketId && (
        <TicketStatusModal
          subtitle={ticket.name}
          selected={statusModalValue}
          currentId={ticket.statusId}
          statuses={statusesFor(ticketStatuses.statuses, statusesFrom(ticket.status), ticket.statusId)}
          assigneeId={ticket.assigneeId}
          onReopen={canReopen ? () => { setStatusModalValue(null); setShowReopen(true); } : undefined}
          onSelect={setStatusModalValue}
          onClose={() => setStatusModalValue(null)}
          onConfirm={async () => {
            // Discarding needs a reason, which the backend requires
            if (ticketStatuses.byId.get(statusModalValue)?.behaviour === "discarded") {
              setDiscardStatusId(statusModalValue);
              setStatusModalValue(null);
              setAskDiscardReason(true);
              return;
            }
            try {
              await changeTicketStatus(workspaceSlug, ticketId, { statusId: statusModalValue });
              toast.success(t("tickets.statusUpdated"));
              fetchTicket(true);
            } catch { toast.error(t("tickets.changeStatusError")); }
            setStatusModalValue(null);
          }}
          t={t}
          tEnum={tEnum}
        />
      )}

      {showReopen && workspaceSlug && ticketId && (
        <ReopenTicketModal
          ticket={ticket}
          workspaceSlug={workspaceSlug}
          canChooseAssignee={can(P.TICKET_ASSIGN)}
          statuses={ticketStatuses.statuses}
          onCancel={() => setShowReopen(false)}
          onConfirm={async (data) => {
            try {
              await reopenTicket(workspaceSlug, ticketId, data);
              toast.success(t("reopen.done"));
              setShowReopen(false);
              fetchTicket(true);
              setActivityKey((k) => k + 1);
            } catch { toast.error(t("reopen.error")); }
          }}
        />
      )}

      {askDiscardReason && workspaceSlug && ticketId && (
        <TicketDiscardReasonModal
          t={t}
          tEnum={tEnum}
          onCancel={() => setAskDiscardReason(false)}
          onSelectReason={async (reason) => {
            setAskDiscardReason(false);
            try {
              await changeTicketStatus(workspaceSlug, ticketId, discardStatusId ? { statusId: discardStatusId } : "discarded", reason);
              toast.success(t("tickets.statusUpdated"));
              fetchTicket(true);
            } catch { toast.error(t("tickets.changeStatusError")); }
          }}
        />
      )}

      {pickupStatus !== null && workspaceSlug && ticketId && (
        <TicketStatusModal
          title={t("tickets.pickup")}
          subtitle={ticket.name}
          selected={pickupStatus}
          statuses={statusesFor(ticketStatuses.statuses, PICKUP_STATUSES)}
          onSelect={setPickupStatus}
          onClose={() => setPickupStatus(null)}
          onConfirm={async () => {
            try {
              await pickupTicket(workspaceSlug, ticketId, { statusId: pickupStatus });
              toast.success(t("tickets.pickedUp"));
              fetchTicket(true);
            } catch { toast.error(t("tickets.pickupError")); }
            setPickupStatus(null);
          }}
          t={t}
          tEnum={tEnum}
        />
      )}

      {showChangesModal && (
        <TicketReviewChangesModal
          changes={getChanges()}
          saving={saving}
          t={t}
          onCancel={() => setShowChangesModal(false)}
          onConfirm={() => { setShowChangesModal(false); handleSave(); }}
        />
      )}

      {showCloseReasonModal && (
        <TicketDiscardReasonModal
          t={t}
          tEnum={tEnum}
          onCancel={() => setShowCloseReasonModal(false)}
          onSelectReason={confirmDiscardReason}
        />
      )}

      {ticketIdProp && header}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
        {/* Main content */}
        <div className="min-w-0 space-y-4">
          {!ticketIdProp && header}
          {/* Tabs: Details / Activity */}
          <div className="flex border-b border-border-card">
            <button
              className={`px-4 py-2 text-sm font-body-semibold cursor-pointer border-b-2 transition-colors ${detailTab === "details" ? "border-primary text-primary" : "border-transparent text-muted hover:text-heading"}`}
              onClick={() => setDetailTab("details")}
            >
              {t("ticketDetail.tabDetails")}
            </button>
            {can(P.TICKET_ACTIVITY_VIEW) && (
              <button
                className={`px-4 py-2 text-sm font-body-semibold cursor-pointer border-b-2 transition-colors ${detailTab === "activity" ? "border-primary text-primary" : "border-transparent text-muted hover:text-heading"}`}
                onClick={() => setDetailTab("activity")}
              >
                {t("ticketDetail.tabActivity")}
              </button>
            )}
          </div>

          {detailTab === "details" ? (
          <>
          <Card className="p-5">
            <p className="text-xs font-body-bold text-muted uppercase tracking-wider mb-3">
              {t("ticketDetail.description")}
            </p>
            {isEditing && draft && canEditFields ? (
              <>
              <MiniEditor
                ref={descriptionEditorRef}
                initialValue={draft.description}
                placeholder={t("ticketCreate.descriptionPlaceholder")}
                ariaLabel={t("ticketDetail.description")}
                minHeight={120}
              />
              {descriptionFiles}
              </>
            ) : (
              <>
                <div
                  className="text-sm text-body leading-relaxed max-w-[80ch] break-words overflow-hidden tiptap"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(ticket.description) }}
                />
                {!!ticket.descriptionQuotedLines && workspaceSlug && ticketId && (
                  <QuotedEmailText lines={ticket.descriptionQuotedLines} load={() => getDescriptionQuotedText(workspaceSlug, ticketId)} />
                )}
                {ticket.descriptionEditedAt && (
                  <button
                    onClick={() => openHistory("description")}
                    className="text-exs text-muted hover:text-primary mt-1 cursor-pointer"
                  >
                    {t("ticketDetail.edited")} {formatDate(ticket.descriptionEditedAt)}
                  </button>
                )}
                {descriptionFiles}
                {aiEnabled && !isReadonly && (() => {
                  const targetLang = user?.language === "es" ? "Spanish" : "English";
                  const slug = workspaceSlug ?? "";
                  const actions = [
                    { key: "improve", label: t("ticketDetail.aiImprove"), action: () => improveText(ticket.description, slug) },
                    { key: `translate:${targetLang}`, label: t("ticketDetail.aiTranslate"), action: () => translateText(ticket.description, slug, targetLang) },
                  ];
                  const canSaveAiCache = can(P.TICKET_EDIT_DESCRIPTION);
                  const cache: Record<string, { source: string; result: string } | null> = { ...(ticket.aiCache ?? {}), ...localAiResults };
                  const cachedEntries = Object.entries(cache).filter(
                    (e): e is [string, { source: string; result: string }] => e[1] !== null && e[1].source === ticket.description,
                  );

                  return (
                    <>
                      <div className="flex gap-3 mt-3 pt-3 border-t border-border-row">
                        {actions.map((item) => (
                          <button
                            key={item.key}
                            onClick={async () => {
                              if (aiProcessing) return;
                              if (ticket.description.length > AI_TEXT_MAX_LENGTH) {
                                toast.error(t("ticketDetail.aiTextTooLong"));
                                return;
                              }
                              setAiProcessing(item.key);
                              try {
                                const result = await item.action();
                                if (canSaveAiCache && workspaceSlug && ticketId) {
                                  await saveAiCache(workspaceSlug, ticketId, item.key, ticket.description, result);
                                  fetchTicket();
                                } else {
                                  setLocalAiResults((prev) => ({ ...prev, [item.key]: { source: ticket.description, result } }));
                                }
                              } catch { /* ignore */ }
                              finally { setAiProcessing(null); }
                            }}
                            disabled={!!aiProcessing}
                            className="text-exs text-muted hover:text-primary transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                            </svg>
                            {aiProcessing === item.key ? t("ticketDetail.aiProcessing") : item.label}
                          </button>
                        ))}
                      </div>
                      {cachedEntries.map(([key, entry]) => (
                        <div key={key} className="mt-3 p-3 bg-primary-50 dark:bg-primary-950/20 border border-primary-200 dark:border-primary-800 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-exs font-body-semibold text-primary">{t("ticketDetail.aiResult")}</p>
                            <button
                              onClick={async () => {
                                if (!canSaveAiCache || localAiResults[key]) {
                                  setLocalAiResults((prev) => ({ ...prev, [key]: null }));
                                  if (!canSaveAiCache) return;
                                }
                                if (workspaceSlug && ticketId && ticket.aiCache?.[key]) {
                                  await clearAiCache(workspaceSlug, ticketId, key);
                                  fetchTicket();
                                }
                              }}
                              className="text-exs text-muted hover:text-danger cursor-pointer"
                            >
                              {t("ticketDetail.aiDismiss")}
                            </button>
                          </div>
                          {/* The description is HTML and the AI keeps it: shown like the description, sanitised; older plain results stay text */}
                          {/<\/?[a-z][^>]*>/i.test(entry.result) ? (
                            <div
                              className="text-sm text-body leading-relaxed max-w-[80ch] break-words overflow-hidden tiptap"
                              dangerouslySetInnerHTML={{ __html: sanitizeHtml(entry.result) }}
                            />
                          ) : (
                            <p className="text-sm text-body whitespace-pre-wrap">{entry.result}</p>
                          )}
                        </div>
                      ))}
                    </>
                  );
                })()}
              </>
            )}
          </Card>

          {/* Comments */}
          <div>
            <p className="text-lg font-body-bold text-heading mt-2 mb-3">
              {t("ticketDetail.comments")} ({comments.length})
            </p>

            <div className="space-y-3 mb-2">
              {comments.map((c) => (
                <Card key={c.id} className="p-4 sm:px-5">
                  <div className="flex items-center justify-between mb-2">
                    {!c.authorId ? (
                    // An automatic message: the workspace speaks, the rule that wrote it said for the team
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-active text-primary" aria-hidden="true">
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-body-semibold text-heading">{t("comment.automatic")}</p>
                        <p className="text-exs text-subtle">
                          {c.automatedBy && t("comment.automaticByRule").replace("{rule}", c.automatedBy.ruleName)}
                          {c.automatedBy && c.createdAt && " · "}
                          {c.createdAt && formatDate(c.createdAt)}
                        </p>
                      </div>
                    </div>
                    ) : (
                    <div data-card-anchor className="flex items-center gap-2">
                      <MemberCardTrigger userId={c.authorId} members={members} navigate={navigate} workspaceSlug={workspaceSlug} anchor="left" focusable={false} className="flex shrink-0 pr-2 -mr-2">
                        {(() => { const cm = getPerson(c.authorId); return <UserAvatar avatarUrl={cm?.avatarUrl} userId={c.authorId} firstName={cm?.firstName} lastName={cm?.lastName} team={isTeamRole(cm?.role)} size="md" />; })()}
                      </MemberCardTrigger>
                      <div className="min-w-0">
                        <p className="text-sm font-body-semibold text-heading">
                          <MemberCardTrigger userId={c.authorId} members={members} navigate={navigate} workspaceSlug={workspaceSlug} anchor="left" className="transition-colors" linkClassName="hover:text-primary">
                            {getMemberName(c.authorId)}
                          </MemberCardTrigger>
                        </p>
                        {c.createdAt && <p className="text-exs text-subtle">{formatDate(c.createdAt)}</p>}
                      </div>
                      {c.editedAt && (
                        <button
                          onClick={() => openHistory("comment", c.id)}
                          className="text-exs text-muted hover:text-primary cursor-pointer"
                        >
                          ({t("ticketDetail.edited")})
                        </button>
                      )}
                    </div>
                    )}
                    <div className="flex items-center gap-2">
                      {c.authorId === user?.id && editingCommentId !== c.id && (
                        <button
                          onClick={() => { setEditingCommentId(c.id); setEditingCommentContent(c.content); }}
                          className="text-exs text-muted hover:text-primary cursor-pointer"
                          title={t("ticketDetail.editComment")}
                        >
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                  {editingCommentId === c.id ? (
                    <div>
                      <MiniEditor
                        ref={commentEditorRef}
                        initialValue={editingCommentContent}
                        ariaLabel={t("ticketDetail.editComment")}
                        minHeight={80}
                      />
                      <div className="flex justify-end gap-2 mt-2">
                        <button onClick={() => { setEditingCommentId(null); setEditingCommentContent(""); }} className="text-xs text-muted hover:text-body cursor-pointer">
                          {t("ticketDetail.cancelEdit")}
                        </button>
                        <button
                          onClick={() => handleEditComment(c.id)}
                          disabled={savingComment}
                          className="text-xs text-primary hover:text-primary-700 font-body-medium cursor-pointer disabled:opacity-50"
                        >
                          {savingComment ? "..." : t("ticketDetail.saveEdit")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`text-sm text-body leading-relaxed max-w-[80ch] ${c.content.startsWith('<') ? 'tiptap' : 'whitespace-pre-wrap'}`}
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderMentions(c.content, members)) }}
                    />
                  )}
                  {!!c.quotedLines && workspaceSlug && ticketId && (
                    <QuotedEmailText lines={c.quotedLines} load={() => getCommentQuotedText(workspaceSlug, ticketId, c.id)} />
                  )}
                  <AttachmentList
                    attachments={groupedAttachments.byComment.get(c.id) ?? []}
                    onOpen={openAttachment}
                    onDelete={(a) => handleDeleteAttachment(a.id)}
                  />
                </Card>
              ))}
            </div>

            {/* Closed until reopened: nobody writes on it, so the box gives way to the way back */}
            {isTerminal ? (
              <Card className="p-4 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-body-semibold text-heading">{t("ticketClosed.title")}</p>
                  <p className="text-xs text-muted mt-0.5">{t(canReopen ? "ticketClosed.reopenHint" : "ticketClosed.askHint")}</p>
                </div>
                {canReopen && (
                  <button
                    type="button"
                    onClick={() => setShowReopen(true)}
                    className="px-3 py-1.5 rounded-md text-xs font-body-semibold border border-amber-600 text-amber-800 hover:bg-amber-50 cursor-pointer dark:text-amber-300 dark:hover:bg-amber-950/40"
                  >
                    ↺ {t("reopen.action")}
                  </button>
                )}
              </Card>
            ) : (
            /* Read-only participants still take part in the conversation */
            <CommentInput
              workspaceSlug={workspaceSlug}
              ticketPeople={members}
              allowMentions={can(P.WORKSPACE_MEMBERS_VIEW)}
              ticketUserIds={mentionIds}
              organizationId={ticket.organizationId}
              loading={sendingComment}
              onSubmit={handleAddComment}
              onSubmitAs={handleAddCommentAs}
              onStageFile={can(P.ATTACHMENT_UPLOAD) ? stageUpload : undefined}
              sendAsStatuses={sendAsStatuses}
              cannedResponses={cannedResponses}
              notice={replyNotice}
              noticeDetail={replyNoticeDetail}
              docked
            />
            )}
          </div>

          {/* Every file of the ticket in one place, folded: each one also shows where it belongs */}
          {attachments.length > 0 && (
            <CollapsibleSection title={`${t("attachments.allFiles")} (${attachments.length})`}>
              <AttachmentList
                attachments={attachments}
                onOpen={openAttachment}
                onDelete={(a) => handleDeleteAttachment(a.id)}
                showUploader
                variant="rows"
              />
            </CollapsibleSection>
          )}

          </>
          ) : (
          <>
            {workspaceSlug && (
              <TicketTimeline
                workspaceSlug={workspaceSlug}
                ticket={ticket}
                comments={comments}
                attachments={attachments}
                members={members}
                getPerson={getPerson}
                onOpenAttachment={openAttachment}
                onGoToDetails={() => setDetailTab("details")}
                refreshKey={activityKey}
              />
            )}
          </>
          )}
        </div>

        <TicketDetailSidebar
          ticket={ticket}
          draft={draft}
          setDraft={setDraft}
          isEditing={isEditing}
          canChangeStatus={canChangeStatus}
          canEditFields={canEditFields}
          canAssign={canAssign}
          canManageFollowers={canManageFollowers}
          canEditTags={canEditTags}
          canEditCustomFields={canEditCustomFields}
          isTerminal={isTerminal}
          pendingTransfer={pendingTransfer}
          participants={participants}
          members={members}
          wsCategories={wsCategories}
          wsProjects={wsProjects}
          editCategories={editCategories}
          setEditCategories={setEditCategories}
          workspaceTags={workspaceTags}
          departments={departments}
          organizations={organizations}
          customFieldDefs={customFieldDefs}
          slaPolicy={slaPolicy}
          slaLocked={slaLocked}
          workspaceSlug={workspaceSlug}
          ticketId={ticketId}
          userId={user?.id}
          getMemberName={getMemberName}
          getPerson={getPerson}
          fetchTicket={fetchTicket}
          fetchParticipants={fetchParticipants}
          handleDraftStatusChange={handleDraftStatusChange}
          navigate={navigate}
          formatDate={formatDate}
          t={t}
          tEnum={tEnum}
        />
      </div>

      {historyModal && (
        <VersionHistoryModal
          title={t("editHistory.title")}
          items={historyItems}
          onClose={closeHistory}
        />
      )}
    </div>
  );
}
