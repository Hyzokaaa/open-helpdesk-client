import { MENTION_CLASS } from "@modules/ticket/domain/render-mentions";
import { listTeams } from "@modules/team/services/team.service";
import { TEAM_MENTION } from "@modules/ticket/domain/render-mentions";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import clsx from "clsx";
import { createPortal } from "react-dom";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Mention from "@tiptap/extension-mention";
import { SuggestionProps, SuggestionKeyDownProps } from "@tiptap/suggestion";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import Button from "@modules/app/modules/ui/components/Button/Button";
import { lookupStaff } from "@modules/workspace/services/workspace.service";
import useWorkspaceMembership from "@modules/workspace/hooks/useWorkspaceMembership";
import useDebouncedValue from "@modules/app/hooks/useDebouncedValue";
import useTranslation from "@modules/app/i18n/useTranslation";
import { CannedResponse } from "@modules/canned-response/services/canned-response.service";
import DropZone from "@modules/app/modules/ui/components/DropZone/DropZone";
import useStagedUploads, { StageFile } from "@modules/attachment/hooks/useStagedUploads";
import StagedFileList from "@modules/attachment/components/StagedFileList";
import { htmlToText } from "@modules/shared/domain/rich-text";
import useUser from "@modules/user/hooks/useUser";
import UserAvatar from "@modules/user/components/UserAvatar";
import NotMemberHint from "@modules/workspace/components/NotMemberHint";
import { mentionCandidates, type MentionCandidate } from "../domain/mention-candidates";
import type { TicketStatusDto } from "@modules/ticket-status/services/ticket-status.service";
import { statusColorHex, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import { mentionMarkup } from "@modules/shared/domain/mention-markup";

// ── Props ─────────────────────────────────────────────────────

/** Resolves to false when sending failed, so the text and the files stay for another try. */
/** How it goes: as a reply the customer reads, or as an internal note only the team reads. */
export interface CommentSendOptions { internal: boolean }
type SubmitComment = (content: string, uploadTokens: string[], options: CommentSendOptions) => void | Promise<boolean | void>;
/** Sends it as a workspace status: the ticket moves to it once the comment is in. */
type SubmitCommentAs = (content: string, uploadTokens: string[], statusId: string, options: CommentSendOptions) => Promise<boolean | void>;

const noStaging: StageFile = () => Promise.reject(new Error("Attachments are not enabled"));

/** Someone the "@" popup can offer; a contact shows their organization beside the name, never an email. */
type MentionPerson = MentionCandidate & { organizationName?: string | null };
/** How long after the last key the team is searched, and how many it brings. */
const MENTION_SEARCH_DELAY = 200;
const MENTION_SEARCH_LIMIT = 10;
const NO_PEOPLE: readonly MentionPerson[] = [];
/** What goes beside a name in the popup: a contact's organization; the team, nothing. */
const orgOf = (m: MentionPerson) => (m.role === "user" ? m.organizationName ?? null : null);

interface Props {
  /** To search the team for "@" while typing. */
  workspaceSlug?: string;
  /** The people the ticket page already knows, with their workspace role: its own and those its comments name. */
  ticketPeople?: readonly MentionPerson[];
  loading: boolean;
  onSubmit: SubmitComment;
  /** With sendAsStatuses, the caret beside Send offers sending it as one of them. */
  onSubmitAs?: SubmitCommentAs;
  /** Enables attaching files: they upload as they are added and go with the comment when it is sent. */
  onStageFile?: StageFile;
  /** The statuses it can be sent as (see statusesFor); none, Send alone. */
  sendAsStatuses?: TicketStatusDto[];
  /** The ticket's own status: listed among them, marked and not chosen. */
  currentStatusId?: string | null;
  cannedResponses?: CannedResponse[];
  /** Off for members who cannot list the workspace members: "@" is then plain text, no popup. */
  allowMentions?: boolean;
  /** The ticket's people, most involved first: the "@" popup offers them first. */
  ticketUserIds?: string[];
  /** The ticket's organization: its contacts come after the ticket's people. */
  organizationId?: string | null;
  /** Kept at the bottom of the screen as a thin bar that opens on click, with a full-screen mode for long replies. */
  docked?: boolean;
  /** A short warning shown over the editor, such as a contact who gets no emails. */
  notice?: string | null;
  /** A second, quieter line under the notice, such as where it comes from. */
  noticeDetail?: string | null;
  /** The team writing: it can choose an internal note instead of a reply. */
  allowInternal?: boolean;
}

// ── Component ─────────────────────────────────────────────────

export default function CommentInput({ workspaceSlug, ticketPeople = NO_PEOPLE, loading, onSubmit, onSubmitAs, onStageFile, sendAsStatuses = [], currentStatusId = null, cannedResponses = [], allowMentions = true, ticketUserIds = [], organizationId = null, docked = false, notice = null, noticeDetail = null, allowInternal = false }: Props) {
  const { t, lang } = useTranslation();
  // Who the text mentions now
  const [mentioned, setMentioned] = useState<{ id: string; label: string }[]>([]);
  // The teams that can be mentioned (agents only see this editor with mentions on)
  const [teams, setTeams] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!allowMentions || !workspaceSlug) return;
    listTeams(workspaceSlug, { silent: true }).then(setTeams).catch(() => setTeams([]));
  }, [allowMentions, workspaceSlug]);
  const staged = useStagedUploads(onStageFile ?? noStaging);
  // A reply or an internal note; the ref is what the editor's placeholder and the send read
  const [internal, setInternal] = useState(false);
  const internalRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // The editor's paste handler is created once, so it reaches the current list through a ref
  const addFilesRef = useRef<((files: File[]) => void) | null>(null);
  addFilesRef.current = onStageFile ? staged.add : null;
  const [showSendMenu, setShowSendMenu] = useState(false);
  const [showCanned, setShowCanned] = useState(false);
  const [cannedSearch, setCannedSearch] = useState("");
  const [cannedIndex, setCannedIndex] = useState(0);
  const [cannedPos, setCannedPos] = useState<{ top: number; left: number } | null>(null);
  const sendMenuRef = useRef<HTMLDivElement>(null);

  // Mention popup state (managed manually, not via tippy)
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionPos, setMentionPos] = useState<{ top: number; left: number } | null>(null);
  const mentionCommandRef = useRef<((attrs: { id: string; label: string }) => void) | null>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);

  // You never mention yourself, so a system admin off the team only misses themselves when typing their own name
  const { user } = useUser();
  const { needsJoin } = useWorkspaceMembership(workspaceSlug);

  // The team matching what follows "@", asked of the server a moment after typing stops; with nothing
  // typed only when the ticket has nobody else to offer. A slower, older answer never replaces a newer one.
  const searchFor = useDebouncedValue(mentionQuery, MENTION_SEARCH_DELAY);
  const [found, setFound] = useState<{ q: string; staff: MentionPerson[] }>({ q: "", staff: [] });
  // Of those mentioned, who would read the notes: agents and teams, not customers
  const noteReaders = mentioned
    .filter((m) => m.id.startsWith(TEAM_MENTION) || [...ticketPeople, ...found.staff].find((p) => p.userId === m.id)?.role !== "user")
    .map((m) => m.label);
  useEffect(() => {
    if (!allowMentions || !workspaceSlug || searchFor === null) return;
    const q = searchFor.trim();
    // With nothing typed the team is not needed while the ticket has people, but its organization's contacts are
    if (!q && ticketUserIds.length > 0 && !organizationId) return;
    let current = true;
    lookupStaff(workspaceSlug, q, MENTION_SEARCH_LIMIT, organizationId)
      .then((staff) => { if (current) setFound({ q, staff }); })
      .catch(() => {});
    return () => { current = false; };
  }, [allowMentions, workspaceSlug, searchFor, ticketUserIds.length, organizationId]);

  const filteredMembers = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim();
    // While the answer for what is typed now is on its way, the previous one is narrowed by name
    const staff = found.q === q ? found.staff
      : found.staff.filter((m) => `${m.firstName} ${m.lastName}`.toLowerCase().includes(q.toLowerCase()));
    const notSelf = (m: MentionPerson) => m.userId !== user?.id;
    const people = mentionCandidates(ticketPeople.filter(notSelf), staff.filter(notSelf), ticketUserIds, mentionQuery);
    // The workspace's teams too, once something is typed: mentioning one tells its agents
    const matchingTeams = q ? teams.filter((team) => team.name.toLowerCase().includes(q.toLowerCase())).slice(0, 3) : [];
    return [...people, ...matchingTeams.map((team): MentionPerson => ({ userId: `${TEAM_MENTION}${team.id}`, firstName: team.name, lastName: "", role: "team" }))];
  }, [ticketPeople, found, ticketUserIds, mentionQuery, user?.id, teams]);
  // Answers arriving while choosing can shorten the list under the highlighted row
  const activeIndex = Math.max(0, Math.min(mentionIndex, filteredMembers.length - 1));
  const typingOwnName = mentionQuery !== null && mentionQuery.length >= 2 && !!user && needsJoin
    && `${user.firstName} ${user.lastName}`.toLowerCase().includes(mentionQuery.toLowerCase());

  const filteredCanned = useMemo(
    () => cannedResponses.filter((r) => r.title.toLowerCase().includes(cannedSearch.toLowerCase())),
    [cannedResponses, cannedSearch],
  );

  // ── Refs for mention suggestion (stale closure fix) ──────

  const mentionIndexRef = useRef(0);
  const filteredMembersRef = useRef<MentionPerson[]>([]);
  mentionIndexRef.current = activeIndex;
  filteredMembersRef.current = filteredMembers;

  // ── Tiptap Mention Extension ──────────────────────────────

  const mentionExtension = useMemo(
    () =>
      Mention.configure({
        HTMLAttributes: {
          // The same look as in the comments once sent
          class: MENTION_CLASS,
        },
        renderLabel({ node }: { node: ProseMirrorNode }) {
          return `@${node.attrs.label}`;
        },
        suggestion: {
          // "@Level 2" or "@Ana Pérez": the search goes on past a space while something matches
          allowSpaces: true,
          // The popup below lists the people itself (filteredMembers), so the extension needs none
          items: () => [],
          render: () => {
            return {
              onStart: (props: SuggestionProps) => {
                mentionCommandRef.current = props.command;
                setMentionQuery(props.query);
                setMentionIndex(0);
                if (props.clientRect && editorContainerRef.current) {
                  const rect = props.clientRect();
                  const container = editorContainerRef.current.getBoundingClientRect();
                  if (rect) setMentionPos({ top: rect.bottom - container.top, left: rect.left - container.left });
                }
              },
              onUpdate(props: SuggestionProps) {
                mentionCommandRef.current = props.command;
                setMentionQuery(props.query);
                if (props.clientRect && editorContainerRef.current) {
                  const rect = props.clientRect();
                  const container = editorContainerRef.current.getBoundingClientRect();
                  if (rect) setMentionPos({ top: rect.bottom - container.top, left: rect.left - container.left });
                }
              },
              onKeyDown(props: SuggestionKeyDownProps) {
                // With nothing to choose the keys are the editor's: "@Ana said…" then Enter sends, as ever
                if (filteredMembersRef.current.length === 0 && props.event.key !== "Escape") return false;
                if (props.event.key === "Escape") {
                  setMentionQuery(null);
                  return true;
                }
                if (props.event.key === "ArrowDown") {
                  setMentionIndex((i) => Math.min(i + 1, filteredMembersRef.current.length - 1));
                  return true;
                }
                if (props.event.key === "ArrowUp") {
                  setMentionIndex((i) => Math.max(Math.min(i, filteredMembersRef.current.length - 1) - 1, 0));
                  return true;
                }
                if (props.event.key === "Enter" || props.event.key === "Tab") {
                  const item = filteredMembersRef.current[mentionIndexRef.current];
                  if (item) {
                    mentionCommandRef.current?.({ id: item.userId, label: `${item.firstName} ${item.lastName}`.trim() });
                  }
                  return true;
                }
                return false;
              },
              onExit() {
                setMentionQuery(null);
                mentionCommandRef.current = null;
              },
            };
          },
        },
      }),
    [],
  );

  // ── Refs for editor keydown handler (always current values) ──

  const submitRef = useRef<() => void>(() => {});
  const mentionQueryRef = useRef<string | null>(null);
  const showCannedRef = useRef(false);
  mentionQueryRef.current = mentionQuery;
  showCannedRef.current = showCanned;

  // ── Tiptap Editor ─────────────────────────────────────────

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        horizontalRule: false,
        dropcursor: false,
        gapcursor: false,
      }),
      Placeholder.configure({
        // Read when shown, so switching to a note changes it without rebuilding the editor
        placeholder: () => t(internalRef.current ? "comment.notePlaceholder" : "ticketDetail.commentPlaceholder"),
      }),
      ...(allowMentions ? [mentionExtension] : []),
    ],
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "comment-editor px-3 py-1.5 text-sm text-body outline-none overflow-auto",
        style: "min-height: 60px; max-height: 200px;",
        "aria-label": t("ticketDetail.addComment"),
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (files.length === 0 || !addFilesRef.current) return false;
        addFilesRef.current(files);
        return true;
      },
      handleKeyDown: (view, event) => {
        // A mention being typed with nothing to choose from does not hold Enter back: it sends as ever
        const choosingMention = mentionQueryRef.current !== null && filteredMembersRef.current.length > 0;
        if (event.key === "Enter" && !event.shiftKey && !choosingMention && !showCannedRef.current) {
          const e = view.state;
          const $from = e.selection.$from;
          const inList = $from.node($from.depth - 1)?.type.name === "listItem";
          const inCodeBlock = $from.parent.type.name === "codeBlock";
          if (inList || inCodeBlock) return false; // let Tiptap handle it

          event.preventDefault();
          submitRef.current();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: current }) => {
      checkCannedTrigger();
      setMentioned(mentionsIn(current.getJSON()));
    },
  }, [mentionExtension, allowMentions]);

  // ── Canned Response Logic ─────────────────────────────────

  const checkCannedTrigger = useCallback(() => {
    if (!editor || !editor.view || cannedResponses.length === 0) return;

    const { state } = editor;
    const { $from } = state.selection;
    const textBefore = $from.parent.textContent.slice(0, $from.parentOffset);
    const slashMatch = textBefore.match(/(^|\s)\/([^\s]*)$/);

    if (slashMatch) {
      setCannedSearch(slashMatch[2]);
      setShowCanned(true);
      setCannedIndex(0);
      // Get cursor position for popup
      if (editorContainerRef.current) {
        const coords = editor.view.coordsAtPos(editor.state.selection.from);
        const container = editorContainerRef.current.getBoundingClientRect();
        setCannedPos({ top: coords.bottom - container.top, left: coords.left - container.left });
      }
    } else {
      setShowCanned(false);
    }
  }, [editor, cannedResponses.length]);

  const insertCannedResponse = useCallback(
    (response: CannedResponse) => {
      if (!editor || !editor.view) return;

      const { state } = editor;
      const { $from } = state.selection;
      const textBefore = $from.parent.textContent.slice(0, $from.parentOffset);
      const slashPos = textBefore.lastIndexOf("/");

      if (slashPos >= 0) {
        const from = $from.start() + slashPos;
        const to = $from.pos;
        editor.chain().focus().deleteRange({ from, to }).insertContent(response.content).run();
      }

      setShowCanned(false);
    },
    [editor],
  );

  // ── Keyboard handling for canned responses ────────────────

  useEffect(() => {
    if (!editor) return;

    let editorDom: HTMLElement;
    try { editorDom = editor.view.dom; } catch { return; }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!showCanned || filteredCanned.length === 0) return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setCannedIndex((i) => Math.min(i + 1, filteredCanned.length - 1));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setCannedIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        insertCannedResponse(filteredCanned[cannedIndex]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setShowCanned(false);
        return;
      }
    };

    editorDom.addEventListener("keydown", handleKeyDown, true);
    return () => editorDom.removeEventListener("keydown", handleKeyDown, true);
  }, [editor, showCanned, filteredCanned, cannedIndex, insertCannedResponse]);

  // ── Submit handlers ───────────────────────────────────────

  const getContent = useCallback((): string => {
    if (!editor) return "";
    const html = editor.getHTML();
    if (html === "<p></p>") return "";
    // Convert mention nodes to @[Name](userId) for backend
    return html.replace(
      /<span[^>]*data-type="mention"[^>]*data-id="([^"]*)"[^>]*data-label="([^"]*)"[^>]*>[^<]*<\/span>/g,
      (_span, id: string, label: string) => mentionMarkup(label, id),
    );
  }, [editor]);

  const editorIsEmpty = useCallback((): boolean => {
    if (!editor) return true;
    return editor.isEmpty;
  }, [editor]);

  // Docked: closed it is a thin bar; expanded it fills the screen
  const [open, setOpen] = useState(!docked);
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // Opened from the bar at the bottom of the window, the box goes back to its place in the page, which may be
  // below the window: the page scrolls to it, so it opens where it was clicked
  useEffect(() => {
    if (!docked || !open || expanded) return;
    const frame = requestAnimationFrame(() => rootRef.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [docked, open, expanded]);


  const chooseInternal = useCallback((asNote: boolean) => {
    internalRef.current = asNote;
    setInternal(asNote);
    setShowSendMenu(false);
    // The placeholder is read when the editor draws: an empty transaction redraws it in the new wording
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr);
  }, [editor]);
  const send = useCallback(async (submit: SubmitComment | undefined) => {
    const content = getContent();
    if (!content || !submit || staged.uploading) return;
    setShowSendMenu(false);
    const sent = await submit(content, staged.tokens, { internal: internalRef.current });
    if (sent === false) return;
    editor?.commands.clearContent();
    staged.clear();
    if (docked) { setOpen(false); setExpanded(false); }
  }, [editor, getContent, staged, docked]);

  const handleSubmit = useCallback(() => send(onSubmit), [send, onSubmit]);
  const handleSubmitAs = useCallback(
    (statusId: string) => send(onSubmitAs && ((content, tokens, options) => onSubmitAs(content, tokens, statusId, options))),
    [send, onSubmitAs],
  );
  const canSendAs = !!onSubmitAs && sendAsStatuses.some((s) => s.id !== currentStatusId);

  // Keep submitRef in sync with handleSubmit
  useEffect(() => { submitRef.current = handleSubmit; }, [handleSubmit]);

  // ── Send menu click outside ───────────────────────────────

  useEffect(() => {
    if (!showSendMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (sendMenuRef.current && !sendMenuRef.current.contains(e.target as Node)) {
        setShowSendMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showSendMenu]);

  // ── Toolbar state ─────────────────────────────────────────

  const [active, setActive] = useState({ bold: false, italic: false, strike: false, code: false, codeBlock: false, bulletList: false, orderedList: false });

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      setActive({
        bold: editor.isActive("bold"),
        italic: editor.isActive("italic"),
        strike: editor.isActive("strike"),
        code: editor.isActive("code"),
        codeBlock: editor.isActive("codeBlock"),
        bulletList: editor.isActive("bulletList"),
        orderedList: editor.isActive("orderedList"),
      });
    };
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor]);

  // ── Docked bar ────────────────────────────────────────────

  const openEditor = useCallback(() => {
    setOpen(true);
    requestAnimationFrame(() => editor?.commands.focus("end"));
  }, [editor]);

  // Open, the box scrolls with the page: once it is below the window (the agent went up to read), a bar at the
  // bottom of the window says a comment is in progress and takes them back to it
  const draftBarRef = useRef<HTMLDivElement>(null);
  const [belowWindow, setBelowWindow] = useState(false);
  // What the box scrolls in: the page, or the panel the ticket opened in
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const box = rootRef.current;
    if (!docked || !open || expanded || !box) { setBelowWindow(false); return; }
    const area = scrollAreaOf(box);
    setScroller(area);
    const observer = new IntersectionObserver(([entry]) => {
      setBelowWindow(!entry.isIntersecting && entry.boundingClientRect.top > (entry.rootBounds?.top ?? 0));
    }, { root: area });
    observer.observe(box);
    return () => observer.disconnect();
  }, [docked, open, expanded]);

  // The bar is pinned to the bottom edge of what is in sight of that scroll area (the window, or the panel), lined
  // up with the box: same column, same width. Pinned by measure, not by sticky: a sticky bar is held by the layout
  // of the page around it, and in the page's scroll area it stopped halfway up the window
  const [barBox, setBarBox] = useState<{ left: number; width: number; bottom: number } | null>(null);
  useEffect(() => {
    const box = rootRef.current;
    if (!belowWindow || !box) { setBarBox(null); return; }
    const measure = () => {
      const r = box.getBoundingClientRect();
      const viewHeight = document.documentElement.clientHeight;
      const visibleBottom = scroller ? Math.min(scroller.getBoundingClientRect().bottom, viewHeight) : viewHeight;
      setBarBox({ left: r.left, width: r.width, bottom: viewHeight - visibleBottom });
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(box);
    if (scroller) resize.observe(scroller);
    window.addEventListener("resize", measure);
    return () => { resize.disconnect(); window.removeEventListener("resize", measure); };
  }, [belowWindow, scroller]);

  // Back to the box, with the cursor where it was
  const backToDraft = useCallback(() => {
    rootRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    editor?.commands.focus(null, { scrollIntoView: false });
  }, [editor]);

  // A click elsewhere folds it back into the bar, but only while nothing is written or attached
  const hasFiles = staged.files.length > 0;
  useEffect(() => {
    if (!docked || !open || expanded || !editor) return;
    const handle = (e: MouseEvent) => {
      if (rootRef.current?.contains(e.target as Node) || draftBarRef.current?.contains(e.target as Node)) return;
      if (editor.isEmpty && !hasFiles) setOpen(false);
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [docked, open, expanded, editor, hasFiles]);

  // Escape leaves full screen, unless a popup in the editor is the one being closed
  const popupOpen = mentionQuery !== null || showCanned;
  useEffect(() => {
    if (!expanded || popupOpen) return;
    const handle = (e: KeyboardEvent) => { if (e.key === "Escape") setExpanded(false); };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [expanded, popupOpen]);

  if (!editor) return null;

  // ── Toolbar button ────────────────────────────────────────

  const TBtn = ({ onAction, children, title, isActive }: {
    onAction: () => void; children: React.ReactNode; title: string; isActive?: boolean;
  }) => (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onAction}
      className={clsx(
        "px-1.5 py-0.5 text-xs rounded transition-colors cursor-pointer",
        isActive ? "bg-primary/10 text-primary" : "text-muted hover:bg-surface-hover hover:text-body",
      )}
    >
      {children}
    </button>
  );

  // Files can be dropped on the editor only where attaching is enabled
  const withDropZone = (node: React.ReactNode) =>
    onStageFile ? (
      <DropZone bare capturePaste={false} onFiles={staged.add} dropHint={t("drop.hint")}>{node}</DropZone>
    ) : node;

  const expandIcon = (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
      {expanded
        ? <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9 3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5 5.25 5.25" />
        : <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />}
    </svg>
  );
  const expandLabel = expanded ? t("ticketDetail.shrinkEditor") : t("ticketDetail.expandEditor");

  return (
    <>
    {/* No room of its own in the page: it only shows at the bottom of the window while the open box is below it */}
    {docked && belowWindow && barBox && createPortal(
      <div ref={draftBarRef} className="fixed z-30" style={{ left: barBox.left, width: barBox.width, bottom: barBox.bottom }}>
        <div className="pb-4 pt-3 bg-gradient-to-t from-page from-80% to-transparent">
          <button
            type="button"
            onClick={backToDraft}
            className="w-full flex items-center gap-2 bg-surface border border-border-input rounded-lg shadow-md px-3 py-2 text-left cursor-pointer hover:border-primary"
          >
            {user && <UserAvatar avatarUrl={user.avatarUrl} userId={user.id} firstName={user.firstName} lastName={user.lastName} size="xs" />}
            <span className="flex-1 text-sm text-body py-1">{t("ticketDetail.commentInProgress")}</span>
            <svg className="w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5 12 21m0 0-7.5-7.5M12 21V3" />
            </svg>
          </button>
        </div>
      </div>,
      // In the layer of the panel the ticket opened in: over the panel, under whatever opens on top of it
      layerOf(rootRef.current) ?? document.body,
    )}
    <div
      ref={rootRef}
      // Closed it stays at the bottom of the window, always at hand; open it takes its place under the comments and
      // scrolls with the page, so it never covers what is being answered
      className={clsx(docked && "pt-3 pb-4", docked && !open && "sticky bottom-0 z-20 bg-gradient-to-t from-page from-80% to-transparent")}
    >
      {docked && !open && (
        <div className="flex items-center gap-2 bg-surface border border-border-input rounded-lg shadow-md px-3 py-2">
          {user && <UserAvatar avatarUrl={user.avatarUrl} userId={user.id} firstName={user.firstName} lastName={user.lastName} size="xs" />}
          <button type="button" onClick={openEditor} className="flex-1 text-left text-sm text-subtle py-1 cursor-text">
            {t("ticketDetail.writeComment")}
          </button>
          <button
            type="button"
            title={expandLabel}
            aria-label={expandLabel}
            onClick={() => { setExpanded(true); openEditor(); }}
            className="p-1.5 rounded text-muted hover:bg-surface-hover hover:text-body cursor-pointer"
          >
            {expandIcon}
          </button>
        </div>
      )}

      {/* Full screen: a backdrop, and a click on it goes back to the normal size */}
      <div
        className={clsx(expanded && "fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4")}
        onMouseDown={(e) => { if (expanded && e.target === e.currentTarget) setExpanded(false); }}
      >
      <div
        role={expanded ? "dialog" : undefined}
        aria-modal={expanded || undefined}
        aria-label={expanded ? t("ticketDetail.addComment") : undefined}
        className={clsx(
          docked && !open && "hidden",
          expanded && "w-full max-w-4xl bg-surface rounded-card shadow-xl p-4 [&_.comment-editor]:!min-h-[65dvh] [&_.comment-editor]:!max-h-[65dvh]",
        )}
      >
      {allowInternal && (
        // Reply or internal note: kept after sending, so a run of notes never turns into a reply by itself
        <div role="radiogroup" aria-label={t("comment.kind")} className="mb-2 inline-flex rounded-lg border border-border-input bg-surface p-0.5 text-xs" data-comment-kind={internal ? "note" : "reply"}>
          {([false, true] as const).map((asNote) => (
            <button
              key={String(asNote)}
              type="button"
              role="radio"
              aria-checked={internal === asNote}
              onClick={() => chooseInternal(asNote)}
              className={clsx(
                "px-3 py-1 rounded-md cursor-pointer transition-colors",
                internal === asNote
                  ? asNote ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-body-semibold" : "bg-surface-active text-primary font-body-semibold"
                  : "text-muted hover:text-body",
              )}
            >
              {t(asNote ? "comment.kind.note" : "comment.kind.reply")}
            </button>
          ))}
        </div>
      )}
      {internal && <p className="mb-2 text-xs text-amber-800 dark:text-amber-300">{t("comment.noteHint")}</p>}
      {/* Mentioned in a note, agents and teams become collaborators: said before it is sent */}
      {internal && noteReaders.length > 0 && (
        <p role="status" className="mb-2 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300">
          {t("comment.noteMakesCollaborators").replace("{names}", noteReaders.join(", "))}
        </p>
      )}
      {notice && !internal && (
        <p className="mb-2 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300">
          {notice}
          {noticeDetail && <span className="block text-exs opacity-80 mt-0.5 break-words">{noticeDetail}</span>}
        </p>
      )}
      {/* Editor with toolbar */}
      {withDropZone(
      <div className={clsx("relative border rounded-lg", internal ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/20" : "border-border-input bg-surface", docked && !expanded && "shadow-md")} ref={editorContainerRef}>
        {mentionQuery !== null && (filteredMembers.length > 0 || typingOwnName) && mentionPos && (
          <div
            className="absolute bg-surface border border-border-input rounded-lg shadow-lg w-80 max-w-full max-h-48 overflow-y-auto overflow-x-hidden z-50"
            style={{ top: mentionPos.top + 4, left: Math.max(0, Math.min(mentionPos.left, (editorContainerRef.current?.clientWidth ?? Infinity) - 320)) }}
          >
            {filteredMembers.map((m, i) => (
              <button
                key={m.userId}
                type="button"
                // One person per line; a contact with their organization beside, so namesakes tell apart
                // without sharing addresses; whole on hover
                title={orgOf(m) ? `${m.firstName} ${m.lastName} · ${orgOf(m)}` : `${m.firstName} ${m.lastName}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  mentionCommandRef.current?.({ id: m.userId, label: `${m.firstName} ${m.lastName}`.trim() });
                }}
                className={clsx(
                  "flex w-full items-baseline gap-2 text-left px-3 py-1.5 text-sm cursor-pointer",
                  i === activeIndex
                    ? "bg-surface-active text-primary"
                    : "text-body hover:bg-surface-hover",
                )}
              >
                <span className="truncate max-w-[65%] shrink-0">{`${m.firstName} ${m.lastName}`.trim()}</span>
                {orgOf(m) && <span className="truncate min-w-0 text-xs text-subtle">{orgOf(m)}</span>}
                {m.role === "team" && <span className="truncate min-w-0 text-xs text-subtle">{t("mention.team")}</span>}
              </button>
            ))}
            {typingOwnName && (
              // Keeps the focus in the editor, so the popup stays open while joining
              <div onMouseDown={(e) => e.preventDefault()} className={clsx("px-3 py-2", filteredMembers.length > 0 && "border-t border-border-card")}>
                <NotMemberHint />
              </div>
            )}
          </div>
        )}

        {showCanned && filteredCanned.length > 0 && cannedPos && (
          <div
            className="absolute bg-surface border border-border-input rounded-lg shadow-lg w-80 max-h-48 overflow-auto z-50"
            style={{ top: cannedPos.top + 4, left: cannedPos.left }}
          >
            {filteredCanned.map((r, i) => (
              <button
                key={r.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertCannedResponse(r);
                }}
                className={clsx(
                  "w-full text-left px-3 py-2 cursor-pointer",
                  i === cannedIndex
                    ? "bg-surface-active text-primary"
                    : "text-body hover:bg-surface-hover",
                )}
              >
                <span className="text-sm font-body-semibold block">{r.title}</span>
                <span className="text-xs text-subtle block truncate">{htmlToText(r.content)}</span>
              </button>
            ))}
          </div>
        )}
        <div className={clsx("flex items-center gap-0.5 px-2 py-1 border-b select-none rounded-t-lg", internal ? "border-amber-300 bg-amber-100/60 dark:border-amber-800 dark:bg-amber-950/40" : "border-border-input bg-surface")}>
          <TBtn title="Bold (Ctrl+B)" isActive={active.bold} onAction={() => editor.chain().focus().toggleBold().run()}>
            <strong>B</strong>
          </TBtn>
          <TBtn title="Italic (Ctrl+I)" isActive={active.italic} onAction={() => editor.chain().focus().toggleItalic().run()}>
            <em>I</em>
          </TBtn>
          <TBtn title="Strikethrough" isActive={active.strike} onAction={() => editor.chain().focus().toggleStrike().run()}>
            <s>S</s>
          </TBtn>
          <span className="w-px h-4 bg-border-input mx-0.5" />
          <TBtn title="Inline Code" isActive={active.code} onAction={() => editor.chain().focus().toggleCode().run()}>
            {'</>'}
          </TBtn>
          <TBtn title="Code Block" isActive={active.codeBlock} onAction={() => editor.chain().focus().toggleCodeBlock().run()}>
            {'{ }'}
          </TBtn>
          <span className="w-px h-4 bg-border-input mx-0.5" />
          <TBtn title="Bullet List" isActive={active.bulletList} onAction={() => editor.chain().focus().toggleBulletList().run()}>
            &bull; List
          </TBtn>
          <TBtn title="Numbered List" isActive={active.orderedList} onAction={() => editor.chain().focus().toggleOrderedList().run()}>
            1. List
          </TBtn>
          {docked && (
            <span className="ml-auto">
              <TBtn title={expandLabel} onAction={() => setExpanded(!expanded)}>{expandIcon}</TBtn>
            </span>
          )}
        </div>

        <EditorContent editor={editor} />
        <StagedFileList files={staged.files} onRemove={staged.remove} onRetry={staged.retry} />
      </div>,
      )}

      {/* Contextual hint */}
      {active.bulletList || active.orderedList ? (
        <p className="text-exs text-subtle mt-1">{t("ticketDetail.hintList")}</p>
      ) : active.codeBlock ? (
        <p className="text-exs text-subtle mt-1">{t("ticketDetail.hintCodeBlock")}</p>
      ) : null}

      {/* Attach and send */}
      <div className="flex items-center justify-end gap-3 mt-2">
        {onStageFile && (
          <div className="mr-auto flex items-center gap-2 min-w-0">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) staged.add(Array.from(e.target.files));
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-xs text-muted hover:text-primary cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="m18.375 12.739-7.693 7.693a4.5 4.5 0 0 1-6.364-6.364l10.94-10.94A3 3 0 1 1 19.5 7.372L8.552 18.32m.009-.01-.01.01m5.699-9.941-7.81 7.81a1.5 1.5 0 0 0 2.112 2.13" />
              </svg>
              {t("attachments.attach")}
            </button>
            <span className="text-exs text-subtle truncate hidden sm:inline">{t("attachments.dropOrPaste")}</span>
          </div>
        )}
        <div className="relative" ref={sendMenuRef}>
          <div className="flex">
            <Button
              size="sm"
              loading={loading}
              onClick={handleSubmit}
              disabled={editorIsEmpty() || staged.uploading}
              className={canSendAs ? "!rounded-r-none !border-r-0" : ""}
            >
              {t(internal ? "comment.addNote" : "ticketDetail.send")}
            </Button>
            {canSendAs && (
              <button
                type="button"
                aria-label={t("ticketDetail.sendAs")}
                aria-expanded={showSendMenu}
                onClick={() => !editorIsEmpty() && !staged.uploading && setShowSendMenu(!showSendMenu)}
                className={clsx(
                  "flex items-center px-1.5 text-white rounded-r-button transition-colors",
                  editorIsEmpty() || staged.uploading ? "bg-primary/50 cursor-not-allowed" : "bg-primary hover:bg-primary-hover cursor-pointer",
                )}
              >
                <svg className={clsx("w-3 h-3 transition-transform", showSendMenu && "rotate-180")} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            )}
          </div>
          {showSendMenu && canSendAs && (
            // Above the button: the box sits at the bottom of the screen, and the list can be long
            <div role="menu" className="absolute bottom-full mb-1 right-0 z-50 w-64 max-h-72 overflow-y-auto rounded-lg border border-border-input bg-surface shadow-lg py-1">
              <p className="px-3 pt-1 pb-1.5 text-exs font-body-semibold uppercase tracking-wide text-muted">{t("ticketDetail.sendAs")}</p>
              {sendAsStatuses.map((s) => {
                const current = s.id === currentStatusId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="menuitem"
                    disabled={current}
                    aria-disabled={current}
                    onClick={() => handleSubmitAs(s.id)}
                    className={clsx(
                      "w-full flex items-center gap-2 px-3 py-1.5 text-left text-sm text-body",
                      current ? "cursor-default" : "hover:bg-surface-hover cursor-pointer",
                    )}
                  >
                    <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: statusColorHex(s.color) }} />
                    <span className="min-w-0 break-words">
                      {ticketStatusLabel(s, t as (key: string) => string, lang)}
                      {current && <span className="text-muted"> ({t("tickets.currentStatus")})</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>
      </div>
    </div>
    </>
  );
}

/** The nearest element that scrolls the box (a panel the ticket opened in), or null for the page itself */
function scrollAreaOf(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/** The fixed layer the box lives in (a panel over the page), or null in the page itself */
function layerOf(el: HTMLElement | null): HTMLElement | null {
  for (let node = el?.parentElement; node && node !== document.body; node = node.parentElement) {
    if (getComputedStyle(node).position === "fixed") return node;
  }
  return null;
}

/** The mentions in the editor's document, each once, in order. */
function mentionsIn(doc: { type?: string; attrs?: Record<string, unknown>; content?: unknown[] }): { id: string; label: string }[] {
  const out: { id: string; label: string }[] = [];
  const walk = (node: { type?: string; attrs?: Record<string, unknown>; content?: unknown[] }) => {
    if (node.type === "mention" && typeof node.attrs?.id === "string" && !out.some((m) => m.id === node.attrs!.id)) {
      out.push({ id: node.attrs.id as string, label: String(node.attrs.label ?? "") });
    }
    for (const child of node.content ?? []) walk(child as typeof node);
  };
  walk(doc);
  return out;
}
