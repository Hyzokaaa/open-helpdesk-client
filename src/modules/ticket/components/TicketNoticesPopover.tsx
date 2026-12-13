import { useEffect, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import NoticeChoiceEditor from "@modules/shared/components/NoticeChoiceEditor";
import { EVERYTHING_ON, cleanNoticeChoice, sameNoticeChoice, tellsEverything, tellsNothing, type NoticeChoice } from "@modules/shared/domain/notice-choice";
import TicketHeaderPopover from "./TicketHeaderPopover";

interface Item<K extends string> { key: K; label: string; hint?: string }

interface Props<E extends string, C extends string> {
  marker: string;
  icon: ReactNode;
  /** The side's name on the button ("Customer notices"), alone when everything is on. */
  name: string;
  title: string;
  value: NoticeChoice<E, C>;
  events: Item<E>[];
  ways: Item<C>[];
  /** Where it was last set, as a past fact; left out when everything is on or nobody is said. */
  origin: string | null;
  /** Whoever may edit the ticket may change it; the rest of the team reads it. */
  canEdit: boolean;
  /** Saves it; throws when it could not be saved. */
  onSave: (value: NoticeChoice<E, C>) => Promise<void>;
}

/**
 * One side's notices on a ticket (its customers', or its agents'): a button in the header saying
 * whether something is off, opening the same editor an email rule has, with where the choice came
 * from, "Turn all on" and "Save". It stays as saved until somebody changes it here; nothing from
 * before is sent late.
 */
export default function TicketNoticesPopover<E extends string, C extends string>({ marker, icon, name, title, value, events, ways, origin, canEdit, onSave }: Props<E, C>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const eventKeys = events.map((e) => e.key);
  const wayKeys = ways.map((w) => w.key);
  // Saved, or changed by somebody else: start again from what the ticket has
  const key = JSON.stringify(value);
  useEffect(() => setDraft(JSON.parse(key)), [key]);

  const save = async (next: NoticeChoice<E, C>) => {
    setSaving(true);
    try {
      await onSave(cleanNoticeChoice(next, eventKeys, wayKeys));
      toast.success(t("ticketDetail.notices.saved"));
    } catch (err) {
      if (!(err as { handled?: boolean })?.handled) {
        toast.error(t("ticketDetail.customerEmails.saveFailed").replace("{error}", (err as { message?: string })?.message || t("emailAddresses.noAnswer")));
      }
    } finally {
      setSaving(false);
    }
  };

  const everything = tellsEverything(value);
  const nothing = tellsNothing(value, eventKeys, wayKeys);
  const changed = !sameNoticeChoice(cleanNoticeChoice(draft, eventKeys, wayKeys), cleanNoticeChoice(value, eventKeys, wayKeys));
  const label = everything ? name : t(nothing ? "ticketDetail.notices.off" : "ticketDetail.notices.someOff").replace("{name}", name);

  return (
    <TicketHeaderPopover marker={marker} label={label} highlighted={!everything} title={title} icon={icon}>
      {!everything && origin && <p className="text-xs text-muted mt-0.5 break-words">{origin}</p>}
      {everything && <p className="text-xs text-muted mt-0.5">{t("ticketDetail.notices.allOn")}</p>}

      {canEdit && !everything && (
        <Button size="xs" color="light" className="mt-3" full loading={saving} onClick={() => save(EVERYTHING_ON)}>{t("ticketDetail.notices.turnAllOn")}</Button>
      )}

      <div className="mt-3">
        <NoticeChoiceEditor value={draft} onChange={setDraft} events={events} ways={ways} ariaLabel={title} disabled={!canEdit || saving} />
      </div>

      {canEdit && changed && (
        <Button size="xs" className="mt-3" full loading={saving} onClick={() => save(draft)}>{t("ticketDetail.notices.save")}</Button>
      )}
      <p className="text-xs text-muted mt-3">{canEdit ? t("ticketDetail.notices.noPast") : t("ticketDetail.customerEmails.readOnly")}</p>
    </TicketHeaderPopover>
  );
}
