import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useEditor, EditorContent, Extension, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import Placeholder from "@tiptap/extension-placeholder";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PmNode } from "@tiptap/pm/model";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import { VARIABLE_TOKEN, type VariableState } from "../../domain/email-templates";

export interface TemplateTextEditorRef {
  insertVariable: (name: string) => void;
  focus: () => void;
}

interface Props {
  /** One line of plain text (subject, headline) or a formatted text. */
  mode: "line" | "rich";
  initialValue: string;
  onChange: (value: string) => void;
  /** Whether a variable exists and means something in this email: how it is drawn. */
  stateOf: (name: string) => VariableState;
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
  placeholder?: string;
  minHeight?: number;
  /** Shows the text without letting it be changed. */
  readOnly?: boolean;
}

const CHIP = "rounded-full px-1.5 py-px border font-body-semibold text-[0.92em] whitespace-nowrap";
const CHIP_CLASS: Record<VariableState, string> = {
  ok: `${CHIP} border-primary/30 bg-primary/10 text-primary`,
  unavailable: `${CHIP} border-red-300 bg-red-50 text-red-700 underline decoration-wavy decoration-red-500 dark:bg-red-950/30 dark:text-red-300`,
  unknown: `${CHIP} border-red-300 bg-red-50 text-red-700 underline decoration-wavy decoration-red-500 dark:bg-red-950/30 dark:text-red-300`,
};

/** Draws every {{variable}} as a chip, red when it does not exist or means nothing in this email. */
const CHIPS_KEY = new PluginKey("templateVariables");

function variableChips(stateRef: { current: (name: string) => VariableState }) {
  const key = CHIPS_KEY;
  const decorate = (doc: PmNode) => {
    const decorations: Decoration[] = [];
    doc.descendants((node, pos) => {
      if (!node.isText || !node.text) return;
      for (const match of node.text.matchAll(VARIABLE_TOKEN)) {
        const from = pos + (match.index ?? 0);
        decorations.push(Decoration.inline(from, from + match[0].length, { class: CHIP_CLASS[stateRef.current(match[1])] }));
      }
    });
    return DecorationSet.create(doc, decorations);
  };
  return Extension.create({
    name: "templateVariables",
    addProseMirrorPlugins() {
      return [new Plugin({
        key,
        state: {
          init: (_, state) => decorate(state.doc),
          apply: (tr, old) => (tr.docChanged || tr.getMeta(key) ? decorate(tr.doc) : old),
        },
        props: { decorations: (state) => key.getState(state) },
      })];
    },
  });
}

/** One line: Enter does nothing and a pasted text loses its line breaks. */
const OneLineDocument = Document.extend({ content: "paragraph" });
const NoEnter = Extension.create({
  name: "noEnter",
  addKeyboardShortcuts() {
    return { Enter: () => true, "Shift-Enter": () => true };
  },
});

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Plain text as paragraphs: a blank line starts a new one, a single break stays. */
function plainToHtml(text: string): string {
  return text.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
}

/**
 * The editor of one field of an email template. What is pasted comes in as plain text, so no
 * colour, size or markup from another program slips in; the server keeps the same few tags.
 */
export default forwardRef<TemplateTextEditorRef, Props>(function TemplateTextEditor(
  { mode, initialValue, onChange, stateOf, labelledBy, describedBy, invalid, placeholder = "", minHeight = 120, readOnly = false },
  ref,
) {
  const { t } = useTranslation();
  const stateRef = useRef(stateOf);
  stateRef.current = stateOf;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [, setTick] = useState(0);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const line = mode === "line";

  const editor = useEditor({
    extensions: line
      ? [OneLineDocument, Paragraph, Text, NoEnter, Placeholder.configure({ placeholder }), variableChips(stateRef)]
      : [
          StarterKit.configure({
            heading: { levels: [3] },
            blockquote: false,
            code: false,
            codeBlock: false,
            strike: false,
            horizontalRule: false,
            underline: false,
            dropcursor: false,
            gapcursor: false,
            link: { openOnClick: false, autolink: false, protocols: ["mailto"], HTMLAttributes: { target: null, rel: null } },
          }),
          Placeholder.configure({ placeholder }),
          variableChips(stateRef),
        ],
    immediatelyRender: false,
    editable: !readOnly,
    content: line ? (initialValue ? `<p>${escapeHtml(initialValue)}</p>` : "") : initialValue || "",
    onUpdate: ({ editor: e }) => onChangeRef.current(line ? e.getText() : e.getHTML()),
    editorProps: {
      attributes: {
        class: clsx(
          "template-editor px-3 py-2 text-sm text-body outline-none overflow-auto",
          !line && "[&_h3]:text-sm [&_h3]:font-body-semibold [&_h3]:text-heading [&_h3]:mb-2 [&_p]:mb-2 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_ul]:mb-2 [&_ol]:mb-2 [&_a]:text-primary [&_a]:underline",
        ),
        style: line ? "white-space: pre-wrap;" : `min-height: ${minHeight}px; max-height: 420px;`,
        role: "textbox",
        "aria-multiline": line ? "false" : "true",
        "aria-labelledby": labelledBy,
        ...(readOnly ? { "aria-readonly": "true", tabindex: "0" } : {}),
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(invalid ? { "aria-invalid": "true" } : {}),
      },
      handlePaste: (view, event) => {
        const text = event.clipboardData?.getData("text/plain");
        if (text == null) return false;
        event.preventDefault();
        if (line) {
          view.dispatch(view.state.tr.insertText(text.replace(/\s*[\r\n]+\s*/g, " ")));
        } else {
          editorRef.current?.chain().focus().insertContent(text.includes("\n") ? plainToHtml(text) : escapeHtml(text)).run();
        }
        return true;
      },
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  // Redraw the chips when what is allowed changes, and keep the invalid mark on the editable element
  useEffect(() => {
    if (!editor) return;
    editor.view.dispatch(editor.state.tr.setMeta(CHIPS_KEY, true));
  }, [editor, stateOf]);
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    if (invalid) dom.setAttribute("aria-invalid", "true");
    else dom.removeAttribute("aria-invalid");
    if (describedBy) dom.setAttribute("aria-describedby", describedBy);
    else dom.removeAttribute("aria-describedby");
  }, [editor, invalid, describedBy]);

  // The toolbar shows what is on where the cursor is
  useEffect(() => {
    if (!editor || line) return;
    const update = () => setTick((n) => n + 1);
    editor.on("transaction", update);
    return () => { editor.off("transaction", update); };
  }, [editor, line]);

  useImperativeHandle(ref, () => ({
    insertVariable: (name: string) => editor?.chain().focus().insertContent(`{{${name}}}`).run(),
    focus: () => editor?.commands.focus(),
  }), [editor]);

  if (!editor) return null;

  const frame = clsx("border rounded-lg bg-surface overflow-hidden focus-within:ring-2 focus-within:ring-primary", invalid ? "border-red-500" : "border-border-input");

  if (line || readOnly) return <div className={frame}><EditorContent editor={editor} /></div>;

  const openLink = () => {
    setLinkUrl(editor.getAttributes("link").href ?? "https://");
    setLinkOpen(true);
  };
  const applyLink = () => {
    const url = linkUrl.trim();
    if (!url || url === "https://") editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    setLinkOpen(false);
  };

  const TBtn = ({ onAction, children, label, active }: { onAction: () => void; children: React.ReactNode; label: string; active?: boolean }) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active ?? undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onAction}
      className={clsx(
        "px-2 h-7 text-xs rounded transition-colors cursor-pointer",
        active ? "bg-primary/10 text-primary" : "text-muted hover:bg-surface-hover hover:text-body",
      )}
    >
      {children}
    </button>
  );

  return (
    <div className={frame}>
      <div role="toolbar" aria-label={t("emailTemplates.toolbar.label")} className="flex flex-wrap items-center gap-0.5 px-2 py-1 border-b border-border-input bg-surface select-none">
        <TBtn label={t("emailTemplates.toolbar.text")} active={editor.isActive("paragraph")} onAction={() => editor.chain().focus().setParagraph().run()}>{t("emailTemplates.toolbar.text")}</TBtn>
        <TBtn label={t("emailTemplates.toolbar.subheading")} active={editor.isActive("heading", { level: 3 })} onAction={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
          <strong>{t("emailTemplates.toolbar.subheading")}</strong>
        </TBtn>
        <span className="w-px h-4 bg-border-input mx-0.5" aria-hidden="true" />
        <TBtn label={t("emailTemplates.toolbar.bold")} active={editor.isActive("bold")} onAction={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></TBtn>
        <TBtn label={t("emailTemplates.toolbar.italic")} active={editor.isActive("italic")} onAction={() => editor.chain().focus().toggleItalic().run()}><em>I</em></TBtn>
        <span className="w-px h-4 bg-border-input mx-0.5" aria-hidden="true" />
        <TBtn label={t("emailTemplates.toolbar.bulletList")} active={editor.isActive("bulletList")} onAction={() => editor.chain().focus().toggleBulletList().run()}>&bull; {t("emailTemplates.toolbar.list")}</TBtn>
        <TBtn label={t("emailTemplates.toolbar.orderedList")} active={editor.isActive("orderedList")} onAction={() => editor.chain().focus().toggleOrderedList().run()}>1. {t("emailTemplates.toolbar.list")}</TBtn>
        <TBtn label={t("emailTemplates.toolbar.link")} active={editor.isActive("link")} onAction={openLink}>{t("emailTemplates.toolbar.link")}</TBtn>
      </div>
      {linkOpen && (
        <div className="flex flex-wrap items-end gap-2 px-2 py-2 border-b border-border-input bg-surface-active">
          <label className="flex-1 basis-48 text-xs font-body-semibold text-heading">
            {t("emailTemplates.toolbar.linkUrl")}
            <input
              autoFocus
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); applyLink(); }
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setLinkOpen(false); editor.commands.focus(); }
              }}
              className="mt-1 w-full rounded-md border border-border-input bg-surface px-2 py-1 text-sm font-normal text-body"
            />
          </label>
          <button type="button" onClick={applyLink} className="text-xs font-body-semibold px-2.5 py-1.5 rounded-md bg-primary-700 text-white cursor-pointer">{t("emailTemplates.toolbar.linkApply")}</button>
          {editor.isActive("link") && (
            <button type="button" onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); setLinkOpen(false); }} className="text-xs px-2.5 py-1.5 rounded-md border-button bg-surface cursor-pointer">
              {t("emailTemplates.toolbar.linkRemove")}
            </button>
          )}
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
});
