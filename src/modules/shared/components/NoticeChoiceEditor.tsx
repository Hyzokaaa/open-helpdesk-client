import { useState } from "react";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import useTranslation from "@modules/app/i18n/useTranslation";
import {
  NOTICE_MODES, eventsTold, noticeModeOf, waysTold, withNoticeEvent, withNoticeMode, withNoticeWay,
  type NoticeChoice, type NoticeMode,
} from "../domain/notice-choice";

interface Item<K extends string> {
  key: K;
  label: string;
  /** A quieter line under it, such as who can be told by this way. */
  hint?: string;
}

interface Props<E extends string, C extends string> {
  value: NoticeChoice<E, C>;
  onChange: (value: NoticeChoice<E, C>) => void;
  events: Item<E>[];
  ways: Item<C>[];
  /** What the control is, for the fields that have no visible label of their own. */
  ariaLabel: string;
  disabled?: boolean;
}

/**
 * Who is told of what, for one side of a ticket: nobody, everything, or the events ticked; and,
 * unless it is nobody, by which ways. The same on an email rule's notifications and on a ticket.
 */
export default function NoticeChoiceEditor<E extends string, C extends string>({ value, onChange, events, ways, ariaLabel, disabled = false }: Props<E, C>) {
  const { t } = useTranslation();
  const eventKeys = events.map((e) => e.key);
  const wayKeys = ways.map((w) => w.key);
  // "Select" stays chosen while its boxes are in use, also with every event ticked or none
  const [picked, setPicked] = useState<NoticeMode | null>(null);
  const stored = noticeModeOf(value, eventKeys, wayKeys);
  const mode = picked === "select" && value.muted !== "all" ? "select" : stored;
  const told = eventsTold(value, eventKeys);
  const by = waysTold(value, wayKeys);

  return (
    <div className="space-y-2" data-notice-choice>
      <Select
        options={NOTICE_MODES}
        label={(m) => t(`noticeChoice.mode.${m}` as any)}
        value={(m) => m === mode}
        onChange={(m) => {
          setPicked(m);
          onChange(withNoticeMode(value, m, wayKeys));
        }}
        ariaLabel={ariaLabel}
        searchable={false}
        size="sm"
        disabled={disabled}
      />
      {mode === "select" && (
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted mb-1">{t("noticeChoice.events")}</legend>
          {events.map((event) => (
            <Checkbox
              key={event.key}
              size="xs"
              disabled={disabled}
              checked={told.includes(event.key)}
              onChange={(on) => onChange(withNoticeEvent(value, event.key, on, eventKeys))}
              label={event.label}
              hint={event.hint}
            />
          ))}
        </fieldset>
      )}
      {mode !== "none" && (
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted mb-1">{t("noticeChoice.ways")}</legend>
          {ways.map((way) => (
            <Checkbox
              key={way.key}
              size="xs"
              disabled={disabled}
              checked={by.includes(way.key)}
              onChange={(on) => onChange(withNoticeWay(value, way.key, on, wayKeys))}
              label={way.label}
              hint={way.hint}
            />
          ))}
        </fieldset>
      )}
    </div>
  );
}
