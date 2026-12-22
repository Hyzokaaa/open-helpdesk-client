import clsx from "clsx";
import { useNavigate } from "react-router";
import { sanitizeHtml } from "@modules/app/security/sanitize-html";
import { escapeHtml, renderMentions, type MentionMember } from "@modules/ticket/domain/render-mentions";
import { isRichText } from "../domain/rich-text";

interface Props {
  /** A description or comment as stored: editor HTML, or plain text from email and older tickets. */
  content: string;
  /** Members to name mentions by; without them a mention shows the name it was written with. */
  members?: readonly MentionMember[];
  /** Where a mention leads (a person's page, the teams page); left out, mentions are plain text. */
  mentionHref?: (id: string) => string | null;
  className?: string;
}

/**
 * Shows stored ticket text the same way everywhere: editor HTML sanitized with mentions
 * highlighted (and linked, when the page says where), plain text escaped with its line breaks
 * kept. Never shows raw markup.
 */
export default function RichContent({ content, members = [], mentionHref, className }: Props) {
  const navigate = useNavigate();
  const rich = isRichText(content);
  const html = rich ? renderMentions(content, members, mentionHref) : renderMentions(escapeHtml(content), members, mentionHref);
  return (
    <div
      className={clsx("break-words", rich ? "tiptap" : "whitespace-pre-wrap", className)}
      // A mention opens its page inside the app, as the rest of the links to people do
      onClick={(e) => {
        // A mention (and any other link inside the app) opens without reloading the page
        const link = (e.target as HTMLElement).closest("a[href^='/']");
        if (!link || !mentionHref || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(link.getAttribute("href") ?? "");
      }}
      dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
    />
  );
}
