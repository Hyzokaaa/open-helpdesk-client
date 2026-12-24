
import { TEAM_NOTICE_EVENTS, TEAM_NOTICE_WAYS, noticeChoiceSummary } from "@modules/shared/domain/notice-choice";
import { nameIn } from "@modules/app/i18n/localized-name";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useTicketStatuses } from "@modules/ticket-status/hooks/useTicketStatuses";
import useTranslation from "@modules/app/i18n/useTranslation";
import LoadError from "@modules/app/modules/ui/components/LoadError/LoadError";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import Card from "@modules/app/modules/ui/components/Card/Card";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import RichContent from "@modules/shared/components/RichContent";
import { htmlToText } from "@modules/shared/domain/rich-text";
import AttachmentList from "@modules/attachment/components/AttachmentList";
import type { TicketAttachment } from "@modules/attachment/services/attachment.service";
import { AuditLogItem, listTicketActivity } from "@modules/audit-log/services/audit-log.service";
import { describeTicketActivity } from "@modules/audit-log/domain/describe-ticket-activity";
import { buildTicketTimeline, type MatchedRule } from "../domain/build-ticket-timeline";
import { actionLabelKey } from "@modules/email-rule/components/rule-labels";
import type { RuleActionType } from "@modules/email-rule/domain/rule-actions";
import { MemberCardTrigger, type CardMember } from "./MemberLink";

interface Person {
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  role?: string;
}

interface TimelineCommentItem {
  id: string;
  /** Null for an automatic message: shown as the system's. */
  authorId: string | null;
  content: string;
  createdAt: string | null;
  /** An internal note, shown as such to the team. */
  internal?: boolean;
}

interface Props {
  /** Where mentions lead, for whoever may open it; left out, they are text */
  mentionHref?: (id: string) => string | null;
  workspaceSlug: string;
  ticket: { id: string; description: string; reporterId: string; createdAt: string | null };
  comments: TimelineCommentItem[];
  attachments: TicketAttachment[];
  members: readonly CardMember[];
  getPerson: (userId: string) => Person | undefined;
  onOpenAttachment: (attachment: TicketAttachment) => void;
  /** Takes the reader to the Details tab, where the conversation is answered. */
  onGoToDetails: () => void;
  refreshKey?: number;
}

/** Texts longer than this start folded, so the story reads at a glance. */
const FOLD_AFTER_CHARS = 400;
/** How much of a message the summary shows. */
const SUMMARY_CHARS = 140;
const SUMMARY_KEY = "ticketTimeline.summary";

function Folded({ content, members, mentionHref }: { content: string; members: readonly CardMember[]; mentionHref?: (id: string) => string | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const long = htmlToText(content).length > FOLD_AFTER_CHARS;
  return (
    <div>
      <div className={long && !open ? "max-h-28 overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent)]" : undefined}>
        <RichContent content={content} members={members} mentionHref={mentionHref} className="text-sm text-body" />
      </div>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="text-xs text-primary hover:underline mt-1 cursor-pointer">
          {open ? t("auditLog.feed.showLess") : t("timeline.showMore")}
        </button>
      )}
    </div>
  );
}

/**
 * The Activity tab: the whole story of the ticket, read-only. The opening request, every comment
 * with its files, and the changes in between as short lines. Answering happens in Details.
 */
export default function TicketTimeline({ workspaceSlug, ticket, comments, attachments, members, mentionHref, getPerson, onOpenAttachment, onGoToDetails, refreshKey }: Props) {
  const { t, tEnum, lang } = useTranslation();
  const ticketStatuses = useTicketStatuses(workspaceSlug);
  /** A workspace status in the reader's language; none for one deleted since. */
  const statusName = (statusId: string) => {
    const status = ticketStatuses.byId.get(statusId);
    return status ? nameIn(status, lang) : undefined;
  };
  /** A status in an entry: the workspace's name when it kept which one, else the behaviour. */
  const statusText = (behaviour: string, statusId: unknown) =>
    (typeof statusId === "string" && statusName(statusId)) || tEnum("status", behaviour);
  const navigate = useNavigate();
  const formatDate = useFormatDate();
  const [activity, setActivity] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  // The changes could not be read: the messages still show, with a note that the changes are missing
  const [activityFailed, setActivityFailed] = useState(false);
  // Bumped by "Try again"
  const [attempt, setAttempt] = useState(0);
  // Summary shows each message as one line; remembered in this browser only
  const [summary, setSummary] = useState(() => {
    try { return localStorage.getItem(SUMMARY_KEY) === "1"; } catch { return false; }
  });
  const chooseSummary = (value: boolean) => {
    setSummary(value);
    try { localStorage.setItem(SUMMARY_KEY, value ? "1" : "0"); } catch { /* storage unavailable */ }
  };

  useEffect(() => {
    listTicketActivity(workspaceSlug, ticket.id)
      .then((items) => { setActivity(items); setActivityFailed(false); })
      .catch(() => setActivityFailed(true))
      .finally(() => setLoading(false));
  }, [workspaceSlug, ticket.id, refreshKey, attempt]);

  const timeline = useMemo(
    () => buildTicketTimeline({ ticket, comments, files: attachments, activity }),
    [ticket, comments, attachments, activity],
  );

  // People who left the workspace are named from the activity entries
  const knownNames = new Map(activity.filter((i) => i.userId && i.userName).map((i) => [i.userId as string, i.userName as string]));
  const nameOf = (userId: string | null) => {
    if (!userId) return t("auditLog.system");
    const p = getPerson(userId);
    if (p) return `${p.firstName} ${p.lastName}`.trim();
    const name = knownNames.get(userId);
    return name ? `${name} (${t("auditLog.formerMember")})` : t("auditLog.system");
  };
  const avatar = (userId: string | null, size: "xs" | "sm") => {
    const p = userId ? getPerson(userId) : undefined;
    const img = <UserAvatar avatarUrl={p?.avatarUrl} userId={userId} firstName={p?.firstName ?? nameOf(userId)} lastName={p?.lastName} team={isTeamRole(p?.role)} size={size} />;
    if (!userId) return img;
    return (
      <MemberCardTrigger userId={userId} members={members} navigate={navigate} workspaceSlug={workspaceSlug} anchor="left" focusable={false} className="flex shrink-0 pr-2 -mr-2">
        {img}
      </MemberCardTrigger>
    );
  };
  // The name opens the same card as the avatar
  const who = (userId: string | null) => {
    if (!userId) return nameOf(userId);
    return (
      <MemberCardTrigger userId={userId} members={members} navigate={navigate} workspaceSlug={workspaceSlug} anchor="left" className="text-left transition-colors" linkClassName="hover:text-primary">
        {nameOf(userId)}
      </MemberCardTrigger>
    );
  };

  if (loading) return null;

  const modeButton = (value: boolean, label: string) => (
    <button
      type="button"
      onClick={() => chooseSummary(value)}
      aria-pressed={summary === value}
      className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${summary === value ? "bg-surface text-heading shadow-sm" : "text-muted hover:text-body"}`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="flex justify-end mb-3">
        <div className="inline-flex bg-surface-hover rounded-full p-0.5 text-xs">
          {modeButton(false, t("timeline.full"))}
          {modeButton(true, t("timeline.summary"))}
        </div>
      </div>
      {activityFailed && (
        <LoadError className="mb-3" message={t("timeline.activityLoadError")} onRetry={() => setAttempt((n) => n + 1)} />
      )}
      <div className="relative ml-1 pl-5 space-y-3 border-l-2 border-border-input">
        {timeline.map((entry, index) => {
          if (entry.kind === "opening" || entry.kind === "comment") {
            const authorId = entry.kind === "opening" ? entry.authorId : entry.comment.authorId;
            const internal = entry.kind === "comment" && !!entry.comment.internal;
            const noteBadge = internal && (
              <span className="text-exs font-body-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">{t("comment.internal")}</span>
            );
            const via = entry.kind === "opening" && entry.via ? ` ${t(entry.via === "email" ? "auditLog.feed.viaEmail" : "auditLog.feed.viaPortal")}` : "";
            // "forwarded by {name}": the name is the agent's link, the words around it as the language puts them
            const [beforeName, afterName = ""] = t("timeline.forwardedBy").split("{name}");
            const forwarded = entry.kind === "opening" && entry.forwardedBy ? <> · {beforeName}{who(entry.forwardedBy)}{afterName}</> : null;
            if (summary) {
              const text = htmlToText(entry.kind === "opening" ? ticket.description : entry.comment.content);
              const excerpt = text.length > SUMMARY_CHARS ? `${text.slice(0, SUMMARY_CHARS).trimEnd()}…` : text;
              return (
                <div key={entry.kind === "comment" ? entry.comment.id : "opening"} className="relative">
                  <span className="absolute -left-[26px] top-1.5 w-2.5 h-2.5 rounded-full bg-primary ring-2 ring-surface" />
                  <div data-card-anchor className="flex items-start gap-2 text-xs">
                    {avatar(authorId, "xs")}
                    <p className="min-w-0 flex-1 text-muted">
                      <span className="font-body-semibold text-body">{who(authorId)}</span>
                      {entry.kind === "opening" && <> {t("timeline.opened")}{via}{forwarded}</>}
                      {internal && <> {noteBadge}</>}
                      : <span className="text-body">{excerpt}</span>
                      {entry.files.length > 0 && <span className="ml-1 whitespace-nowrap">· 📎 {entry.files.length}</span>}
                    </p>
                    <span className="text-exs text-subtle shrink-0">{formatDate(entry.at)}</span>
                  </div>
                </div>
              );
            }
            return (
              <div key={entry.kind === "comment" ? entry.comment.id : "opening"} className="relative">
                <span className="absolute -left-[26px] top-5 w-2.5 h-2.5 rounded-full bg-primary ring-2 ring-surface" />
                <Card className={internal ? "p-4 !bg-amber-50 !border-amber-300 dark:!bg-amber-950/20 dark:!border-amber-800" : "p-4"}>
                  <div data-card-anchor className="flex items-center gap-2 mb-2">
                    {avatar(authorId, "sm")}
                    <p className="text-xs text-body font-body-semibold">{who(authorId)}</p>
                    {noteBadge}
                    {entry.kind === "opening" && <p className="text-xs text-muted">{t("timeline.opened")}{via}{forwarded}</p>}
                    <p className="text-exs text-subtle ml-auto">{formatDate(entry.at)}</p>
                  </div>
                  <Folded content={entry.kind === "opening" ? ticket.description : entry.comment.content} members={members} mentionHref={mentionHref} />
                  <AttachmentList attachments={entry.files} onOpen={onOpenAttachment} />
                </Card>
              </div>
            );
          }
          if (entry.kind === "rules") {
            const { checked, rules, ruleEffects } = entry;
            // Each matching rule with what it did; a status by its workspace name
            const did = (rule: MatchedRule) => rule.actions.map((type) => {
              const label = t(actionLabelKey(type as RuleActionType));
              const status = type === "set-status" && rule.statusId ? statusName(rule.statusId) : undefined;
              return status ? `${label} (${status})` : label;
            });
            return (
              <div key="rules" className="relative">
                <span className="absolute -left-[26px] top-1.5 w-2.5 h-2.5 rounded-full bg-surface border-2 border-subtle" />
                <div data-card-anchor className="flex items-start gap-2 text-xs text-muted">
                  {avatar(null, "xs")}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p>
                      <span className="font-body-semibold text-body">{t("timeline.rulesTitle")}</span>
                      {checked !== null && <> · {t(rules.length > 0 ? "timeline.rulesChecked" : "timeline.rulesNoneMatched").replace("{count}", String(checked))}</>}
                    </p>
                    {rules.map((rule, i) => (
                      <p key={i}>
                        {t("timeline.ruleMatched").replace("{rule}", rule.name)}
                        {rule.actions.length > 0 && <>: {did(rule).join(" · ")}</>}
                        {rule.stopped && <> · {t("timeline.ruleStopped")}</>}
                      </p>
                    ))}
                    {ruleEffects.participants > 0 && <p>{t("timeline.ruleFollowers").replace("{count}", String(ruleEffects.participants))}</p>}
                    {ruleEffects.notified > 0 && <p>{t("timeline.ruleNotified").replace("{count}", String(ruleEffects.notified))}</p>}
                    {ruleEffects.emailsStoppedBy && <p>{t("timeline.ruleEmailsStopped").replace("{rule}", ruleEffects.emailsStoppedBy)}</p>}
                    {ruleEffects.confirmationStoppedBy && <p>{t("timeline.ruleConfirmationStopped").replace("{rule}", ruleEffects.confirmationStoppedBy)}</p>}
                    {ruleEffects.teamSilencedBy && ruleEffects.teamSilenced && (
                      <p>
                        {t("timeline.ruleTeamNotices")
                          .replace("{rule}", ruleEffects.teamSilencedBy)
                          .replace("{what}", noticeChoiceSummary(ruleEffects.teamSilenced, TEAM_NOTICE_EVENTS, TEAM_NOTICE_WAYS, (e) => t(`noticeChoice.teamEvent.${e}` as any), (w) => t(`noticeChoice.way.${w}` as any), t).toLowerCase())}
                      </p>
                    )}
                    {ruleEffects.skippedActions.map((type) => (
                      <p key={type}>{t("timeline.ruleSkipped").replace("{action}", t(actionLabelKey(type as RuleActionType)))}</p>
                    ))}
                    {ruleEffects.unassignedStatus && (
                      <p className="text-amber-700 dark:text-amber-400">{t("timeline.ruleUnassigned").replace("{status}", ruleEffects.unassignedStatus)}</p>
                    )}
                  </div>
                  <span className="text-exs text-subtle shrink-0">{formatDate(entry.at)}</span>
                </div>
              </div>
            );
          }
          if (entry.kind === "reopened") {
            const meta = (entry.activity.metadata ?? {}) as { reason?: string; note?: string; previousResolvedBy?: string | null; reopenCount?: number; before?: { status?: string }; after?: { status?: string }; beforeStatusId?: string; afterStatusId?: string };
            // People are stored as "Name (email)"; the name reads enough here
            const previousResolver = meta.previousResolvedBy ? String(meta.previousResolvedBy).replace(/s*([^()]*@[^()]*)s*$/, "") : null;
            const label = <span className="font-body-semibold text-amber-800 dark:text-amber-300">{t("timeline.reopened")}{meta.reopenCount ? ` · ${t("reopen.badge").replace("{count}", String(meta.reopenCount))}` : ""}</span>;
            return (
              <div key={entry.activity.id} className="relative">
                <span className="absolute -left-[27px] top-1.5 w-3 h-3 rounded-full bg-amber-500 border-2 border-surface" />
                {summary ? (
                  <div data-card-anchor className="flex items-start gap-2 text-xs text-muted">
                    {avatar(entry.authorId, "xs")}
                    <p className="min-w-0 flex-1">
                      <span className="font-body-semibold text-body">{who(entry.authorId)}</span> {label}
                      {meta.reason && <> · {tEnum("reopenReason", meta.reason)}</>}
                    </p>
                    <span className="text-exs text-subtle shrink-0">{formatDate(entry.at)}</span>
                  </div>
                ) : (
                  <Card className="p-3 border-amber-300 bg-amber-50/60 dark:bg-amber-950/30 dark:border-amber-800">
                    <div data-card-anchor className="flex items-start gap-2">
                      {avatar(entry.authorId, "sm")}
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="text-body"><span className="font-body-semibold">{who(entry.authorId)}</span> {label}</p>
                        {meta.reason && <p className="text-xs text-secondary-text mt-0.5">{tEnum("reopenReason", meta.reason)}{meta.before?.status && meta.after?.status && <> · {statusText(meta.before.status, meta.beforeStatusId)} → {statusText(meta.after.status, meta.afterStatusId)}</>}</p>}
                        {meta.note && <p className="text-sm text-body mt-1.5 whitespace-pre-wrap">"{meta.note}"</p>}
                        {previousResolver && <p className="text-xs text-muted mt-1.5">{t("resolution.hadResolved").replace("{name}", previousResolver)}</p>}
                      </div>
                      <span className="text-exs text-subtle shrink-0">{formatDate(entry.at)}</span>
                    </div>
                  </Card>
                )}
              </div>
            );
          }
          if (entry.kind === "files") {
            return (
              <div key={`files-${index}`} className="relative">
                <span className="absolute -left-[26px] top-1.5 w-2.5 h-2.5 rounded-full bg-surface border-2 border-subtle" />
                <div data-card-anchor className="flex items-start gap-2 text-xs text-muted">
                  {avatar(entry.authorId, "xs")}
                  <div className="min-w-0 flex-1">
                    <p><span className="font-body-semibold text-body">{who(entry.authorId)}</span> {t("timeline.addedFiles")}</p>
                    <AttachmentList attachments={entry.files} onOpen={onOpenAttachment} />
                  </div>
                  <span className="text-exs text-subtle shrink-0">{formatDate(entry.at)}</span>
                </div>
              </div>
            );
          }
          return (
            <div key={entry.items[0].id} className="relative">
              <span className="absolute -left-[26px] top-1.5 w-2.5 h-2.5 rounded-full bg-surface border-2 border-subtle" />
              <div data-card-anchor className="flex items-start gap-2 text-xs text-muted">
                {avatar(entry.authorId, "xs")}
                <p className="min-w-0 flex-1">
                  <span className="font-body-semibold text-body">{who(entry.authorId)}</span>{" "}
                  {entry.items.map((item) => describeTicketActivity(item, t as (k: string) => string, tEnum, statusName)).join(" · ")}
                </p>
                <span className="text-exs text-subtle shrink-0">{formatDate(entry.at)}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-subtle mt-4">
        {t("timeline.readOnly")}{" "}
        <button type="button" onClick={onGoToDetails} className="text-primary hover:underline cursor-pointer">
          {t("ticketDetail.details")}
        </button>
      </p>
    </div>
  );
}
