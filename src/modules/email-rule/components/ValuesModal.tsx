import { useEffect, useId, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import { cleanValueList, repeatedValueIndexes, splitValues } from "../domain/rule-conditions";
import { RowIconButton, TrashIcon } from "./RuleIcons";
import { tabForKey } from "@modules/shared/domain/tab-keys";

const MODES = ["one-by-one", "paste"] as const;

interface Props {
  /** What the values are for, as the title: "From · starts with". */
  title: string;
  values: string[];
  onApply: (values: string[]) => void;
  onClose: () => void;
}

type Mode = "one-by-one" | "paste";

/**
 * The values of a condition, edited in their own window: added one by one (a pasted list is split),
 * or pasted whole as text, one per line. Every value can be corrected where it is; repeats are
 * marked and dropped when applied.
 */
export default function ValuesModal({ title, values, onApply, onClose }: Props) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>("one-by-one");
  const [list, setList] = useState<string[]>(values);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [text, setText] = useState(values.join("\n"));
  const addRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The safe choice gets the focus: Enter keeps the edits, never throws them away
  const keepButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const baseId = useId();
  // Asked in the window itself: Escape, the X, a click outside or Cancel would otherwise drop what was typed
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const confirmToggled = useRef(false);
  // After a value is removed its button is gone: the next value's, else the previous one's, else the add input
  const focusAfterRemove = useRef<number | null>(null);

  // The pasted text is the list while that tab is open
  const current = mode === "paste" ? splitValues(text) : list;
  const repeated = useMemo(() => repeatedValueIndexes(current), [current]);
  const filled = current.filter((v) => v.trim()).length;
  const changed = JSON.stringify(current.map((v) => v.trim()).filter(Boolean)) !== JSON.stringify(values.map((v) => v.trim()).filter(Boolean));

  useEffect(() => {
    if (!confirmToggled.current) return;
    (confirmDiscard ? keepButton : cancelButton).current?.focus();
  }, [confirmDiscard]);

  useEffect(() => {
    const index = focusAfterRemove.current;
    if (index === null) return;
    focusAfterRemove.current = null;
    const buttons = listRef.current?.querySelectorAll<HTMLElement>("[data-row-button=remove-value]") ?? [];
    (buttons[Math.min(index, buttons.length - 1)] ?? addRef.current)?.focus();
  }, [list]);

  const toggleConfirm = (open: boolean) => {
    confirmToggled.current = true;
    setConfirmDiscard(open);
  };
  /** Closing with changes asks first; asked already, closing again means "keep editing". */
  const requestClose = () => {
    if (confirmDiscard) toggleConfirm(false);
    else if (changed) toggleConfirm(true);
    else onClose();
  };
  const removeValue = (position: number, shownIndex: number) => {
    focusAfterRemove.current = shownIndex;
    setList((l) => l.filter((_, k) => k !== position));
  };

  const switchTo = (next: Mode) => {
    if (next === mode) return;
    if (next === "paste") setText(list.filter((v) => v.trim()).join("\n"));
    else setList(splitValues(text));
    setMode(next);
  };

  const add = (raw: string) => {
    const added = splitValues(raw);
    if (added.length > 0) setList((l) => [...l, ...added]);
    setDraft("");
    addRef.current?.focus();
  };

  const query = search.trim().toLowerCase();
  const shown = list.map((value, i) => ({ value, i })).filter(({ value }) => !query || value.toLowerCase().includes(query));

  return (
    <Sheet closeLabel={t("common.close")} onClose={requestClose} size="md">
      <h3 className="text-lg font-body-bold text-heading mb-4 pr-10">{title}</h3>

      <div role="tablist" aria-label={title} className="flex gap-1 mb-3">
        {MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            id={`${baseId}-tab-${m}`}
            aria-selected={mode === m}
            aria-controls={`${baseId}-panel`}
            // One tab stop; the arrows, Home and End move between the tabs (the ARIA tabs pattern)
            tabIndex={mode === m ? 0 : -1}
            onKeyDown={(e) => {
              const next = tabForKey<Mode>(e.key, MODES, mode);
              if (!next) return;
              e.preventDefault();
              switchTo(next);
              document.getElementById(`${baseId}-tab-${next}`)?.focus();
            }}
            onClick={() => switchTo(m)}
            className={clsx("px-3 py-1 rounded-md text-sm cursor-pointer", mode === m ? "bg-primary-50 text-primary font-body-semibold dark:bg-primary-950/40" : "text-muted hover:text-body")}
          >
            {t(m === "paste" ? "emailRules.pasteList" : "emailRules.oneByOne")}
          </button>
        ))}
      </div>

      {/* One panel whose content follows the selected tab */}
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${mode}`}>
      {mode === "one-by-one" ? (
        <>
          <div className="flex gap-2 mb-3">
            <input
              ref={addRef}
              value={draft}
              autoFocus
              aria-label={t("emailRules.addValue")}
              placeholder={t("emailRules.addValueHint")}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  // Inside the rule's form: Enter adds the value, it never saves the rule
                  e.preventDefault();
                  add(draft);
                }
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text");
                if (/[,;\n]/.test(pasted)) {
                  e.preventDefault();
                  add(draft + pasted);
                }
              }}
              className="flex-1 min-w-0 h-9 px-3 rounded-md border border-border-input bg-surface text-sm text-body outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            />
            <Button type="button" color="light" onClick={() => add(draft)} disabled={!draft.trim()}>
              {t("common.add")}
            </Button>
          </div>

          {list.length > 8 && (
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("emailRules.searchValues").replace("{count}", String(list.length))}
              aria-label={t("emailRules.searchValues").replace("{count}", String(list.length))}
              className="w-full h-8 px-3 mb-2 rounded-md border border-border-input bg-surface text-sm text-body outline-none focus:border-primary-500"
            />
          )}

          <div ref={listRef} className="rounded-lg border border-border-card max-h-80 overflow-auto">
            {list.length === 0 ? (
              <p className="text-sm text-muted p-3">{t("emailRules.noValuesYet")}</p>
            ) : shown.length === 0 ? (
              <p className="text-sm text-muted p-3">{t("emailRules.noValueMatches")}</p>
            ) : (
              shown.map(({ value, i }, shownIndex) => (
                <div key={i} className="flex items-center gap-2 px-2 py-1 border-b border-border-card last:border-b-0">
                  <span className="w-6 shrink-0 text-right text-xs text-muted">{i + 1}</span>
                  <input
                    value={value}
                    aria-label={t("emailRules.valueNumber").replace("{n}", String(i + 1))}
                    aria-invalid={repeated.has(i) || undefined}
                    aria-describedby={repeated.has(i) ? `${baseId}-${i}` : undefined}
                    onChange={(e) => setList((l) => l.map((v, k) => (k === i ? e.target.value : v)))}
                    onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                    className={clsx(
                      "flex-1 min-w-0 h-7 px-2 rounded border text-sm text-body bg-transparent outline-none focus:border-primary-500",
                      repeated.has(i) ? "border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-800" : "border-transparent hover:border-border-input",
                    )}
                  />
                  {/* Said in words too, not only by the colour */}
                  {repeated.has(i) && <span id={`${baseId}-${i}`} className="shrink-0 text-xs font-body-semibold text-red-600 dark:text-red-400">{t("emailRules.repeated")}</span>}
                  <RowIconButton label={t("emailRules.removeValue").replace("{value}", value)} marker="remove-value" onClick={() => removeValue(i, shownIndex)}>
                    <TrashIcon />
                  </RowIconButton>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <>
          <textarea
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            aria-label={t("emailRules.pasteList")}
            className="w-full h-64 p-3 rounded-lg border border-border-input bg-surface text-sm font-mono text-body outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
          />
          <p className="text-xs text-muted mt-1">{t("emailRules.pasteHint")}</p>
        </>
      )}
      </div>

      {confirmDiscard && (
        <div role="alertdialog" aria-labelledby={`${baseId}-discard`} className="mt-4 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-3 text-xs text-body">
          <p id={`${baseId}-discard`} className="font-body-semibold">{t("emailRules.discardValues")}</p>
          <div className="flex gap-2 mt-3">
            <Button ref={keepButton} size="xs" type="button" color="light" onClick={() => toggleConfirm(false)}>{t("emailRules.keepEditing")}</Button>
            <Button size="xs" type="button" color="danger" onClick={onClose}>{t("discard.confirm")}</Button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 mt-4 pt-4 border-t border-border-card">
        <p className="mr-auto text-xs text-muted">
          {t("emailRules.valueCount").replace("{count}", String(filled))}
          {repeated.size > 0 && <span className="text-red-600 dark:text-red-400"> · {t("emailRules.repeatedCount").replace("{count}", String(repeated.size))}</span>}
        </p>
        <Button ref={cancelButton} type="button" color="light" onClick={requestClose}>{t("common.cancel")}</Button>
        <Button type="button" onClick={() => onApply(cleanValueList(current))}>{t("emailRules.apply")}</Button>
      </div>
    </Sheet>
  );
}
