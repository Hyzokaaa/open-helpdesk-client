import { mentionPath } from "../domain/render-mentions";
import TicketAssigneesModal from "../components/TicketAssigneesModal";
import useMyTeamIds from "@modules/team/hooks/useMyTeamIds";
import { directAgentIds, hasAssignees, isDirectAssignee, refsOf, assignErrorKey, releaseOutcome, releaseTexts } from "../domain/ticket-assignees";
import clsx from "clsx";
import RichContent from "@modules/shared/components/RichContent";
import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { Link, useParams, useNavigate, useLocation } from "react-router";
import { toast } from "react-toastify";
import Card from "@modules/app/modules/ui/components/Card/Card";
import MiniEditor, { MiniEditorRef } from "@modules/app/modules/ui/components/MiniEditor/MiniEditor";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import CommentInput, { type CommentSendOptions } from "@modules/comment/components/CommentInput";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import { useSheetCloseGuard } from "@modules/app/modules/ui/components/Sheet/sheet-close-guard";
import Lightbox from "@modules/app/modules/ui/components/Lightbox/Lightbox";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import useUser from "@modules/user/hooks/useUser";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import Button from "@modules/app/modules/ui/components/Button/Button";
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
import useWorkspaceFeatures from "@modules/workspace/hooks/useWorkspaceFeatures";
import useConfig from "@modules/app/hooks/useConfig";
import TicketAiResults from "../components/TicketAiResults";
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
import { reopenTicket, reopenTicketAsRequester } from "../services/ticket.service";
import RequesterReopenPanel from "../components/RequesterReopenPanel";
import TicketDetailSidebar from "../components/TicketDetailSidebar";
import useVersionHistory from "../hooks/useVersionHistory";
import useTicketDetail from "../hooks/useTicketDetail";
import useTicketEdit from "../hooks/useTicketEdit";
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
  const { aiEnabled } = useConfig();
  const features = useWorkspaceFeatures(workspaceSlug);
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
    loading,
    loadError,
    activityKey, setActivityKey,
    can,
    role,
    fetchTicket,
    fetchComments,
    fetchAttachments,
    fetchParticipants,
    handleDroppedFiles,
    getMemberName,
    getPerson,
  } = useTicketDetail({ workspaceSlug, ticketId, t });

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
    onDirtyChange, onClose, navigate, t, tEnum, initialMode: startMode,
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
  // Sending a reply as a discarded status: the reason it waits for
  const [sendAsDiscard, setSendAsDiscard] = useState<{ resolve: (reason: string | null) => void } | null>(null);
  const [showReopen, setShowReopen] = useState(false);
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
  // The team on this ticket: an agent who asked for it is not, unless they follow it (older servers: the role)
  const teamOnTicket = ticket?.viewerIsTeam ?? (isTeamRole(role) || !!user?.isSystemAdmin);
  // Reading the internal notes can change without leaving the page (a transfer accepted, assigned, made a
  // collaborator, a team taken off): the comments and files then load again, with or without the notes
  const notesAccess = useRef<{ ticketId: string; viewerIsTeam: boolean | undefined } | null>(null);
  useEffect(() => {
    if (!ticket) return;
    const before = notesAccess.current;
    notesAccess.current = { ticketId: ticket.id, viewerIsTeam: ticket.viewerIsTeam };
    if (before && before.ticketId === ticket.id && before.viewerIsTeam !== ticket.viewerIsTeam) {
      fetchComments();
      fetchAttachments();
    }
  }, [ticket, fetchComments, fetchAttachments]);
  // Mentions lead to the person's (or the teams') page for the agents, as names do elsewhere
  // A mention is a link only for whoever may open what it leads to (a person's page needs managing members)
  const mentionHref = workspaceSlug && (isTeamRole(role) || !!user?.isSystemAdmin)
    ? mentionPath(workspaceSlug, { people: can(P.WORKSPACE_MEMBERS_MANAGE) || !!user?.isSystemAdmin, teams: can(P.TEAM_VIEW) || !!user?.isSystemAdmin })
    : undefined;
  // Agents only move tickets assigned to them; an open one goes through pickup instead.
  const myTeamIds = useMyTeamIds(workspaceSlug, !can(P.TICKET_VIEW));
  const canMoveStatus = !!ticket && canMoveTicketStatus(ticket, user?.id, can, myTeamIds);

  const canChangeStatus = isEditing && !isReadonly && canMoveStatus && (isTerminal ? can(P.TICKET_CHANGE_STATUS_DISCARDED) : can(P.TICKET_CHANGE_STATUS));
  const canEditFields = isEditing && !isReadonly && (isTerminal ? can(P.TICKET_EDIT_DISCARDED) : can(P.TICKET_EDIT_DESCRIPTION));
  const canEditName = isEditing && !isReadonly && can(P.TICKET_EDIT_NAME);
  const canAssign = isEditing && !isReadonly && can(P.TICKET_ASSIGN);
  // Followers change at once, like the menu actions, so they do not wait for edit mode
  const canManageFollowers = !isReadonly && can(P.TICKET_PARTICIPANTS_MANAGE);
  // Collaborators read the internal notes: chosen by admins, supervisors and whoever has the ticket
  const canManageCollaborators = !isReadonly && !!ticket && (can(P.TICKET_ASSIGN) || canMoveTicketStatus(ticket, user?.id, () => false, myTeamIds));
  const canEditTags = isEditing && !isReadonly && (isTerminal ? can(P.TICKET_EDIT_DISCARDED) : can(P.TICKET_EDIT_TAGS));
  const canEditCustomFields = isEditing && !isReadonly && can(P.TICKET_EDIT_DESCRIPTION) && features.has("custom-fields");

  // Menu actions take effect immediately, so they must not depend on being in edit mode.
  const canTransfer = !isReadonly && can(P.TICKET_TRANSFER) && !can(P.TICKET_ASSIGN) && ticket && (isDirectAssignee(ticket, user?.id) || ticket.reporterId === user?.id);
  const canDelete = !isReadonly && can(P.TICKET_DELETE);
  const canAssignAction = !isReadonly && can(P.TICKET_ASSIGN) && !isTerminal;
  // Who cannot assign may still let go of their own ticket, back to the queue
  const canRelease = !isReadonly && !can(P.TICKET_ASSIGN) && !isTerminal && !!ticket && !!user && isDirectAssignee(ticket, user.id);
  const canPickup = !isReadonly && can(P.TICKET_PICKUP) && ticket?.status === "open";
  const canReopen = !isReadonly && !!ticket && canReopenTicket(ticket, can);
  const canDiscard = !isReadonly && !!ticket && canDiscardFromQueue(ticket, user?.id, can);
  const canChangeStatusAction = !isReadonly && canMoveStatus && (isTerminal ? can(P.TICKET_CHANGE_STATUS_DISCARDED) : can(P.TICKET_CHANGE_STATUS));
  // "Send as": open work only, never discarded (it asks why) nor the status it has; the queue
  // only for who can send it back there, as on the board
  const sendAsStatuses = !ticket || isReadonly || isTerminal || !canMoveStatus || !can(P.TICKET_CHANGE_STATUS)
    ? []
    // The same ones "Change status" offers, its own included (marked); the queue only for who may assign
    : statusesFor(ticketStatuses.statuses, statusesFrom(ticket.status).filter((b) => b !== "open" || can(P.TICKET_ASSIGN)), ticket.statusId);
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
  const handleAddComment = async (content: string, uploadTokens: string[], { internal }: CommentSendOptions): Promise<boolean> => {
    if (!workspaceSlug || !ticketId) return false;
    setSendingComment(true);
    try {
      await createComment(workspaceSlug, ticketId, content, { uploadTokens, internal });
      fetchComments();
      fetchParticipants();
      if (uploadTokens.length > 0) fetchAttachments();
      setActivityKey((k) => k + 1);
      return true;
    } catch (err) {
      if (!(err as HttpResponseError)?.handled) toast.error(t("ticketDetail.commentError"));
      return false;
    } finally {
      setSendingComment(false);
    }
  };

  /** Sends the comment as a status: the server refuses both or does both, the comment first. */
  const handleAddCommentAs = async (content: string, uploadTokens: string[], statusId: string, { internal }: CommentSendOptions): Promise<boolean> => {
    if (!workspaceSlug || !ticketId) return false;
    const status = ticketStatuses.byId.get(statusId);
    // Discarding needs a reason, as when changing the status; cancelled, nothing is sent
    const discardReason = status?.behaviour === "discarded"
      ? await new Promise<string | null>((resolve) => setSendAsDiscard({ resolve }))
      : undefined;
    if (discardReason === null) return false;
    setSendingComment(true);
    try {
      const sent = await createComment(workspaceSlug, ticketId, content, { uploadTokens, statusId, discardReason, internal });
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
      if (!(err as HttpResponseError)?.handled) toast.error(t("ticketDetail.sendAsError"));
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
    assigneeIds: ticket ? directAgentIds(ticket) : [],
    reporterId: ticket?.reporterId,
    followerIds: participants.map((p) => p.userId),
    commentAuthorIds: comments.flatMap((c) => (c.authorId ? [c.authorId] : [])),
    selfId: user?.id,
  }), [ticket?.assignees, ticket?.reporterId, participants, comments, user?.id]);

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

  if (!ticket) {
    if (!loadError) return null;
    const gone = loadError === "not-found";
    return (
      <EmptyState
        icon="tickets"
        variant={gone ? "no-results" : "empty"}
        title={t(gone ? "ticketDetail.goneTitle" : "ticketDetail.loadError")}
        description={gone ? t(user?.isSystemAdmin ? "ticketDetail.goneAdmin" : "ticketDetail.gone") : undefined}
        className="mt-8"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {!gone && <Button size="sm" onClick={() => fetchTicket()}>{t("emailTemplates.retry")}</Button>}
            {onClose
              ? <Button size="sm" color="light" onClick={onClose}>{t("common.close")}</Button>
              : <Button size="sm" color="light" onClick={() => navigate(workspacePath(workspaceSlug, "tickets"))}>{t("ticketDetail.backToTickets")}</Button>}
            {gone && user?.isSystemAdmin && (
              <Button size="sm" color="light" onClick={() => navigate("/dashboard/admin/deleted")}>{t("ticketDetail.openDeletedItems")}</Button>
            )}
          </div>
        }
      />
    );
  }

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
          message: releaseTexts(releaseOutcome(ticket.assignees, user?.id, myTeamIds), t).message,
          confirmLabel: t("ticketDetail.release"),
          danger: false,
          onConfirm: async () => {
            setConfirmAction(null);
            if (!workspaceSlug || !ticketId) return;
            try {
              // Only they let go: other agents and teams on it stay
              await assignTicket(workspaceSlug, ticketId, refsOf(ticket.assignees).filter((a) => !(a.type === "agent" && a.id === user?.id)));
              toast.success(releaseTexts(releaseOutcome(ticket.assignees, user?.id, myTeamIds), t).done);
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
        onTeamNoticesChanged={(teamNotices) => {
          setTicket((current) => (current ? { ...current, teamNotices } : current));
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
        <TicketAssigneesModal
          workspaceSlug={workspaceSlug!}
          current={ticket.assignees}
          allowUnassign
          t={t}
          onClose={() => setShowAssignModal(false)}
          onSubmit={async (assignees) => {
            // Refused, the modal stays open with the choice, to change it
            try {
              await assignTicket(workspaceSlug, ticketId, assignees);
              toast.success(t(assignees.length ? "tickets.assigned" : "ticketDetail.released"));
              fetchTicket(true);
              setShowAssignModal(false);
            } catch (error) { toast.error(t(assignErrorKey(error, "ticketDetail.actionError"))); }
          }}
        />
      )}

      {statusModalValue !== null && workspaceSlug && ticketId && (
        <TicketStatusModal
          subtitle={ticket.name}
          selected={statusModalValue}
          currentId={ticket.statusId}
          statuses={statusesFor(ticketStatuses.statuses, statusesFrom(ticket.status), ticket.statusId)}
          assigned={hasAssignees(ticket)}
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

      {sendAsDiscard && (
        <TicketDiscardReasonModal
          t={t}
          tEnum={tEnum}
          onCancel={() => { sendAsDiscard.resolve(null); setSendAsDiscard(null); }}
          onSelectReason={(reason) => { sendAsDiscard.resolve(reason); setSendAsDiscard(null); }}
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
            {can(P.TICKET_ACTIVITY_VIEW) && teamOnTicket && (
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
                <RichContent content={ticket.description} members={members} mentionHref={mentionHref} className="text-sm text-body leading-relaxed overflow-hidden" />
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
                {aiEnabled && workspaceSlug && ticketId && teamOnTicket && (
                  <TicketAiResults
                    workspaceSlug={workspaceSlug}
                    ticketId={ticketId}
                    description={ticket.description}
                    language={user?.language || "en"}
                    canAsk={!isReadonly && features.has("ai")}
                    canEditDescription={!isReadonly && (isTerminal ? can(P.TICKET_EDIT_DISCARDED) : can(P.TICKET_EDIT_DESCRIPTION))}
                    nameOf={getMemberName}
                    onDescriptionChanged={fetchTicket}
                  />
                )}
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
                <Card key={c.id} className={clsx("p-4 sm:px-5", c.internal && "!bg-amber-50 !border-amber-300 dark:!bg-amber-950/20 dark:!border-amber-800")} data-internal-note={c.internal || undefined}>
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
                      {c.internal && (
                        <span className="text-exs font-body-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200" title={t("comment.internalHint")}>
                          {t("comment.internal")}
                        </span>
                      )}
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
                    <RichContent content={c.content} members={members} mentionHref={mentionHref} className="text-sm text-body leading-relaxed" />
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

            {/* Closed until reopened: nobody writes on it, so the box gives way to the way back. An agent
                who asked for it says it is not solved, as its requester does in the portal */}
            {isTerminal && ticket.viewerIsRequester && ticket.status === "resolved" && ticket.requesterReopenUntil !== undefined ? (
              <RequesterReopenPanel
                t={t}
                reopenUntil={ticket.requesterReopenUntil}
                onReopen={async (message) => {
                  if (!workspaceSlug || !ticketId) return;
                  await reopenTicketAsRequester(workspaceSlug, ticketId, message);
                  fetchTicket(true);
                  fetchComments();
                }}
              />
            ) : isTerminal ? (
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
              currentStatusId={ticket.statusId}
              cannedResponses={cannedResponses}
              notice={replyNotice}
              noticeDetail={replyNoticeDetail}
              allowInternal={teamOnTicket}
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
                mentionHref={mentionHref}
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
          canManageCollaborators={canManageCollaborators}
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
          workspaceSlug={workspaceSlug}
          ticketId={ticketId}
          userId={user?.id}
          viewerIsStaff={isTeamRole(role) || !!user?.isSystemAdmin}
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
