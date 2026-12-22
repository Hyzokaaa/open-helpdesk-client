import { workspacePath } from "@modules/workspace/domain/workspace-path";
import { decodeEntities } from "@modules/shared/domain/rich-text";
import { replaceMentions } from "@modules/shared/domain/mention-markup";
/**
 * Turns the `@[Name](userId)` mention markup stored in comments into the
 * highlighted span the ticket page renders.
 *
 * The output is HTML that goes through `dangerouslySetInnerHTML`, so the
 * display name — which comes from user-controlled profile fields — is escaped
 * before it is interpolated. The caller must still pass the result through
 * `sanitizeHtml` before rendering: this function only guarantees the name
 * cannot break out of the span, not that `content` itself is safe.
 */

export interface MentionMember {
  userId: string;
  firstName: string;
  lastName: string;
}

export const MENTION_CLASS =
  "inline-block bg-primary-50 text-primary font-body-semibold rounded px-0.5 mx-0.5 dark:bg-primary-950/40 dark:text-primary-300";

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/** How a team is mentioned: @[Level 1](team:<id>). Mirrors the backend. */
export const TEAM_MENTION = "team:";

/**
 * `href`, when given, turns each mention into a link (a person's page, or the teams page for a
 * team); a null href leaves that one as text. The page follows links inside the app without reloading.
 */
export function renderMentions(content: string, members: readonly MentionMember[], href?: (id: string) => string | null): string {
  return replaceMentions(content, (storedName, id) => {
    const current = members.find((m) => m.userId === id);
    // The stored name sits inside the comment's HTML, already escaped there: decoded first, so it is escaped once
    const displayName = current ? `${current.firstName} ${current.lastName}` : decodeEntities(storedName);
    const to = href?.(id);
    return to
      ? `<a href="${escapeHtml(to)}" class="${MENTION_CLASS} hover:underline">@${escapeHtml(displayName)}</a>`
      : `<span class="${MENTION_CLASS}">@${escapeHtml(displayName)}</span>`;
  });
}

/**
 * Where a mention leads in a workspace: a person's page, or the team's page, only for
 * whoever may open them (`can`); for anyone else it stays text, rather than a link to a refusal.
 */
export function mentionPath(workspaceSlug: string, can: { people: boolean; teams: boolean }): (id: string) => string | null {
  return (id) => {
    if (id.startsWith(TEAM_MENTION)) {
      // The team's own page; an id that is not one leads nowhere
      const teamId = id.slice(TEAM_MENTION.length);
      return can.teams && /^[\w-]+$/.test(teamId) ? workspacePath(workspaceSlug, `teams/${teamId}`) : null;
    }
    if (!can.people) return null;
    // The id comes from the comment's text: one that is not an id ("../settings") leads nowhere
    return /^[\w-]+$/.test(id) ? workspacePath(workspaceSlug, `members/${id}`) : null;
  };
}
