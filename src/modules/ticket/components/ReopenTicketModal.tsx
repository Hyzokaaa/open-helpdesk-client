import { type TicketAssigneeRef, type TicketAssigneeView, assigneeName, directAgentIds, refsOf } from "../domain/ticket-assignees";
import AssigneeStack from "./AssigneeStack";
import TicketAssigneesModal from "./TicketAssigneesModal";
import { useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import useFormatDate from "@modules/app/hooks/useFormatDate";
import type { PersonCard, PersonSummary } from "@modules/shared/domain/person-summary";
import StaffLookupField, { type StaffChoice } from "@modules/workspace/components/StaffLookupField";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import { REOPEN_NOTE_MIN_LENGTH, TEAM_REOPEN_REASONS, type TicketReopenReason } from "../services/ticket.service";
import { initialReopenStatus, reopenNoteLength, reopenTargetsFor, type ReopenTarget } from "../domain/ticket-reopen";
import type { TicketStatusDto } from "@modules/ticket-status/services/ticket-status.service";
import { statusesFor, ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";

export interface ReopenTicketTarget {
  ticketNumber: string;
  name: string;
  status: string;
  /** Who it is assigned to: a reopen goes back to them unless another person is chosen. */
  assignees?: TicketAssigneeView[];
  resolvedById: string | null;
  resolvedAt: string | null;
  /** Whether whoever resolved it left a comment then; unknown when left out. */
  resolvedWithComment?: boolean;
  /** Its people still in the workspace, with their role: who is still on the team. */
  people?: Record<string, PersonCard>;
  /** The names the ticket carries, also of those who left. */
  resolvedBy?: PersonSummary | null;
}

interface Props {
  ticket: ReopenTicketTarget;
  /** To search the team for who takes it. */
  workspaceSlug: string;
  /** Whether the viewer may choose who takes it (ticket.assign). */
  canChooseAssignee: boolean;
  /** The board column the card was dropped on (a status, or a behaviour): the modal starts there. */
  droppedOn?: string;
  /** The workspace's statuses, to choose the one it goes back to. */
  statuses: TicketStatusDto[];
  onConfirm: (data: { reason: TicketReopenReason; note: string; assignees?: TicketAssigneeRef[]; status: ReopenTarget; statusId?: string }) => Promise<void>;
  onCancel: () => void;
}

const SELECT_CLASS = "flex-1 h-8 rounded-md border border-border-input bg-surface text-sm text-body px-2 cursor-pointer";

/**
 * Reopening is deliberate: a reason and an explanation of at least 20 characters, both
 * required, unlike the one-click discard. It says what will happen before it does.
 */
export default function ReopenTicketModal({ ticket, workspaceSlug, canChooseAssignee, droppedOn, statuses, onConfirm, onCancel }: Props) {
  const { t, tEnum, lang } = useTranslation();
  const formatDate = useFormatDate();
  const id = useId();
  const firstRadio = useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState<TicketReopenReason | null>(null);
  const [note, setNote] = useState("");
  const [triedSubmit, setTriedSubmit] = useState(false);
  const [saving, setSaving] = useState(false);

  const people = ticket.people ?? {};
  const onTeam = (userId: string | null): userId is string => !!userId && !!people[userId] && isTeamRole(people[userId].role);
  // The ones the picker chose stay known by name too
  const [picked, setPicked] = useState<StaffChoice | null>(null);
  const nameOf = (userId: string | null) => {
    if (!userId) return null;
    const p = people[userId]
      ?? (picked?.userId === userId ? picked : undefined)
      ?? (ticket.assignees ?? []).flatMap((a) => (a.type === "agent" && a.id === userId ? [{ firstName: a.firstName ?? "", lastName: a.lastName ?? "" }] : []))[0]
      ?? (ticket.resolvedBy?.id === userId ? ticket.resolvedBy : undefined);
    return p ? `${p.firstName} ${p.lastName}`.trim() : null;
  };
  // Whoever had it, or resolved it, if still on the team; otherwise the queue
  const defaultAssignee = [...directAgentIds(ticket), ticket.resolvedById].find(onTeam) ?? null;
  // Where it goes follows the column it was dropped on; who takes it, whoever had it
  const options = statusesFor(statuses, reopenTargetsFor(canChooseAssignee));
  const [targetId, setTargetId] = useState<string>(() => initialReopenStatus(options, droppedOn, canChooseAssignee));
  // The statuses may load after the modal opens
  useEffect(() => { if (!targetId && options.length) setTargetId(initialReopenStatus(options, droppedOn, canChooseAssignee)); }, [options.length]);
  const targetStatus = options.find((s) => s.id === targetId);
  const target = (targetStatus?.behaviour ?? "in-progress") as ReopenTarget;
  // Who takes it: whoever had it still on the team (agents and teams), else who resolved it, else nobody
  const [chosen, setChosen] = useState<TicketAssigneeView[]>(() => {
    const kept = (ticket.assignees ?? []).filter((a) => a.type === "team" || onTeam(a.id));
    if (kept.length) return kept;
    return defaultAssignee ? [{ type: "agent", id: defaultAssignee, firstName: people[defaultAssignee]?.firstName, lastName: people[defaultAssignee]?.lastName }] : [];
  });
  const [choosing, setChoosing] = useState(false);

  useEffect(() => { firstRadio.current?.focus(); }, []);

  const length = reopenNoteLength(note);
  const valid = !!reason && length >= REOPEN_NOTE_MIN_LENGTH;
  const resolver = nameOf(ticket.resolvedById);
  // The queue takes nobody
  const goesTo = target === "open" ? [] : chosen;
  const goesToNames = goesTo.map((a) => (a.type === "agent" ? nameOf(a.id) ?? assigneeName(a) : assigneeName(a))).filter(Boolean).join(", ");
  const notified = [...new Set([...goesTo.map((a) => (a.type === "agent" ? nameOf(a.id) ?? assigneeName(a) : assigneeName(a))), nameOf(ticket.resolvedById)].filter(Boolean))].join(", ");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if (!valid || !reason) return;
    setSaving(true);
    try {
      await onConfirm({
        reason,
        note: note.trim(),
        status: target,
        ...(targetStatus && { statusId: targetStatus.id }),
        // Choosing someone else gives it to them alone; left as it was, it goes back to whoever had it
        // Always the list shown: what the form says is what happens
        ...(canChooseAssignee && target !== "open" ? { assignees: refsOf(goesTo) } : {}),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet closeLabel={t("common.close")} size="sm" onClose={onCancel}>
      <form onSubmit={submit} aria-labelledby={`${id}-title`} aria-describedby={`${id}-desc`}>
        <h3 id={`${id}-title`} className="text-base font-body-bold text-heading mb-1">
          {t("reopen.title").replace("{ticket}", ticket.ticketNumber)}
        </h3>
        <p id={`${id}-desc`} className="text-sm text-muted mb-3">{t("reopen.intro")}</p>

        {ticket.status === "resolved" && resolver && (
          <p className="text-xs text-secondary-text bg-surface-hover rounded-md px-3 py-2 mb-4">
            {t("reopen.resolvedBy").replace("{name}", resolver)}
            {ticket.resolvedAt && <> · {formatDate(ticket.resolvedAt)}</>}
            {ticket.resolvedWithComment === false && <> · <span className="text-amber-800 dark:text-amber-300">{t("reopen.noClosingComment")}</span></>}
          </p>
        )}

        <fieldset className="mb-4">
          <legend className="text-sm font-body-semibold text-heading mb-2">
            {t("reopen.why")} <span className="text-red-600" aria-hidden="true">*</span>
            <span className="sr-only"> ({t("reopen.required")})</span>
          </legend>
          <div className="flex flex-col gap-1.5">
            {TEAM_REOPEN_REASONS.map((r, i) => (
              <label
                key={r}
                className={clsx(
                  "flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer transition-colors",
                  reason === r ? "border-amber-600 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200" : "border-border-input hover:bg-surface-hover text-body",
                )}
              >
                <input
                  ref={i === 0 ? firstRadio : undefined}
                  type="radio"
                  name={`${id}-reason`}
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-amber-700"
                />
                {tEnum("reopenReason", r)}
              </label>
            ))}
          </div>
          {triedSubmit && !reason && <p role="alert" className="text-xs text-red-600 mt-1.5">{t("reopen.chooseReason")}</p>}
        </fieldset>

        <div className="mb-4">
          <label htmlFor={`${id}-note`} className="block text-sm font-body-semibold text-heading mb-1">
            {t("reopen.explain")} <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <p id={`${id}-note-help`} className="text-xs text-muted mb-1.5">{t("reopen.teamOnly")}</p>
          <textarea
            id={`${id}-note`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required
            aria-invalid={triedSubmit && length < REOPEN_NOTE_MIN_LENGTH}
            aria-describedby={`${id}-note-help ${id}-note-count`}
            rows={4}
            className="w-full bg-surface rounded-input border border-border-input px-3 py-2 text-sm text-body outline-none focus:border-primary-400"
          />
          <p
            id={`${id}-note-count`}
            aria-live="polite"
            className={clsx("text-xs mt-1", length >= REOPEN_NOTE_MIN_LENGTH ? "text-muted" : triedSubmit ? "text-red-600" : "text-muted")}
          >
            {t("reopen.count").replace("{count}", String(length)).replace("{min}", String(REOPEN_NOTE_MIN_LENGTH))}
          </p>
        </div>

        <div className="mb-4 text-sm flex flex-col gap-2">
          <label className="flex items-center gap-2 text-secondary-text">
            <span className="w-24 shrink-0">{t("reopen.goesTo")}</span>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className={SELECT_CLASS}
            >
              {options.map((s) => (
                <option key={s.id} value={s.id}>{ticketStatusLabel(s, t as (key: string) => string, lang)}</option>
              ))}
            </select>
          </label>
          {target === "open" ? (
            <p className="text-xs text-muted">{t("reopen.queueTakesNobody")}</p>
          ) : canChooseAssignee ? (
            <div className="flex items-center gap-2 text-secondary-text">
              <span id={`${id}-assignee`} className="w-24 shrink-0">{t("reopen.assignedTo")}</span>
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <AssigneeStack assignees={goesTo} size="xs" />
                <span className="truncate">{goesToNames || "—"}</span>
              </div>
              <button type="button" className="text-xs text-primary hover:underline cursor-pointer shrink-0" onClick={() => setChoosing(true)}>{t("reopen.chooseSomeone")}</button>
            </div>
          ) : goesTo.length ? (
            <p className="text-secondary-text">{t("reopen.assignedTo")} {goesToNames}</p>
          ) : null}
          {choosing && (
            <TicketAssigneesModal
              workspaceSlug={workspaceSlug}
              current={chosen}
              t={t}
              onClose={() => setChoosing(false)}
              onSubmit={async (_refs, named) => {
                setChosen(named);
                setChoosing(false);
              }}
            />
          )}
          {/* Work needs somebody: with nobody to take it, it lands in the queue, as the backend does */}
          {target !== "open" && !goesTo.length && (
            <p className="text-xs text-amber-800 dark:text-amber-300">{t("reopen.nobodyGoesToQueue")}</p>
          )}
        </div>

        <p className="text-xs text-muted mb-5">
          {notified ? t("reopen.weTell").replace("{names}", notified) : ""} {t("reopen.requesterTold")}
        </p>

        <div className="flex justify-end gap-2">
          <Button size="sm" color="light" type="button" onClick={onCancel}>{t("ticketDetail.cancel")}</Button>
          <button
            type="submit"
            disabled={saving}
            aria-disabled={!valid || undefined}
            className={clsx(
              "px-3 py-1.5 rounded-md text-sm font-body-semibold text-white transition-colors",
              valid ? "bg-amber-700 hover:bg-amber-800 cursor-pointer" : "bg-amber-700/50 cursor-not-allowed",
            )}
          >
            {t("reopen.confirm")}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
