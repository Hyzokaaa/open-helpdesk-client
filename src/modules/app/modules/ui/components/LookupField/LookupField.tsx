import { ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { DROPDOWN_MAX_HEIGHT, type DropdownPosition, dropdownPosition } from "../Select/dropdown-position";
import { FLOATING_LAYER_ATTRIBUTE } from "../Sheet/floating-layer";
import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import { useFormInputId } from "@modules/app/modules/ui/components/FormInput/form-input-context";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useDebouncedValue from "@modules/app/hooks/useDebouncedValue";
import useTranslation from "@modules/app/i18n/useTranslation";

interface Props<T> {
  value: T | null;
  onChange: (item: T | null) => void;
  /** Asks the server for what matches the text (a few, the closest first). */
  search: (text: string) => Promise<T[]>;
  getId: (item: T) => string;
  /** What the box shows once an item is chosen. */
  getLabel: (item: T) => string;
  /** One suggestion in the list; the label alone when not given. */
  renderOption?: (item: T) => ReactNode;
  /** Items that cannot be chosen here. */
  excludeIds?: string[];
  placeholder?: string;
  /** Names the box for screen readers when no visible label is attached. */
  ariaLabel?: string;
  /** Extra classes for the box, such as its width. */
  className?: string;
  /** Shows the first suggestions on focus, before anything is typed: a short list reads like a plain dropdown. */
  suggestOnFocus?: boolean;
  /** Focuses the box when it appears. */
  autoFocus?: boolean;
  /** Items shown but not choosable (an empty team, say): the option itself should say why. */
  isDisabled?: (item: T) => boolean;
}

/**
 * Picks one item out of many by typing: the server is asked when typing pauses, so it works the same
 * with forty items or forty thousand. Emptying the box clears the choice. The suggestions float
 * over the page, as a Select's list does, so a sheet or a scrolling box never cuts them.
 */
export default function LookupField<T>({ value, onChange, search, getId, getLabel, renderOption, excludeIds = [], placeholder, ariaLabel, className, suggestOnFocus = false, autoFocus = false, isDisabled }: Props<T>) {
  const { t } = useTranslation();
  const formId = useFormInputId();
  const listId = useId();
  const [text, setText] = useState(value ? getLabel(value) : "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [results, setResults] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const query = useDebouncedValue(text.trim());
  // An empty box asks for the first suggestions once it is open, when the field offers them
  const wantsSuggestions = suggestOnFocus && open && !query;
  const chosenLabel = value ? getLabel(value) : null;

  // Typing over a choice clears it: what was typed stays in the box instead of being emptied
  const clearedByTyping = useRef(false);
  // A choice made from outside (or cleared) shows in the box
  useEffect(() => {
    if (chosenLabel === null && clearedByTyping.current) { clearedByTyping.current = false; return; }
    setText(chosenLabel ?? "");
  }, [chosenLabel]);

  useEffect(() => {
    // Something is chosen (typing clears the choice): nothing to look up
    if (value || (!query && !wantsSuggestions)) { setResults([]); return; }
    // The text is still being typed: wait for it to settle rather than search what it was
    if (text.trim() !== query) return;
    let current = true;
    setLoading(true);
    search(query)
      .then((found) => { if (current) { setResults(found); setActive(-1); } })
      .catch(() => { if (current) setResults([]); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
    // The search function may be recreated on each render; the text and the choice drive the lookup
  }, [query, chosenLabel, wantsSuggestions]);

  const suggestions = results.filter((item) => !excludeIds.includes(getId(item)));
  const showList = open && !value && (!!query || suggestOnFocus);

  // Where the list floats: under the box, or above it when there is more room there
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState<DropdownPosition>({ left: 0, width: 0, maxHeight: DROPDOWN_MAX_HEIGHT });
  const place = useCallback(() => {
    if (inputRef.current) setPos(dropdownPosition(inputRef.current.getBoundingClientRect(), window.innerHeight));
  }, []);
  useLayoutEffect(() => {
    if (!showList) return;
    place();
    // Follows the box while the page or the sheet scrolls; closes once the box is out of sight
    const onScroll = (e: Event) => {
      if (listRef.current?.contains(e.target as Node)) return;
      const rect = inputRef.current?.getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top > window.innerHeight) { setOpen(false); return; }
      place();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [showList, place]);

  const pick = (item: T) => {
    if (isDisabled?.(item)) return;
    onChange(item);
    setText(getLabel(item));
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (suggestions.length ? (i + step + suggestions.length) % suggestions.length : -1));
    } else if (e.key === "Enter" && showList) {
      e.preventDefault();
      if (active >= 0 && suggestions[active]) pick(suggestions[active]);
    } else if (e.key === "Escape" && showList) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className={clsx("relative", className)}>
      <input
        ref={inputRef}
        id={formId}
        className={inputClass({ size: "sm", full: true, extra: "pr-8" })}
        value={text}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { setText(e.target.value); setOpen(true); if (value) { clearedByTyping.current = true; onChange(null); } }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        autoFocus={autoFocus}
        onKeyDown={onKeyDown}
      />
      {loading && <Spinner width={14} className="absolute right-2.5 top-1/2 -translate-y-1/2" />}
      {showList && createPortal(
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          {...{ [FLOATING_LAYER_ATTRIBUTE]: "" }}
          style={pos}
          className="fixed z-[9999] overflow-y-auto rounded-lg border border-border-input bg-surface py-1 shadow-lg"
        >
          {suggestions.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted" role="presentation">{loading ? t("userLookup.searching") : t("lookup.none")}</li>
          ) : suggestions.map((item, i) => (
            <li
              key={getId(item)}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              aria-disabled={isDisabled?.(item) || undefined}
              // Before the input's blur, so the click lands
              onMouseDown={(e) => { e.preventDefault(); pick(item); }}
              onMouseEnter={() => setActive(i)}
              className={clsx("px-3 py-1.5", isDisabled?.(item) ? "cursor-not-allowed opacity-60" : "cursor-pointer", i === active && "bg-surface-active")}
            >
              {renderOption ? renderOption(item) : <span className="block text-sm text-body truncate">{getLabel(item)}</span>}
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </div>
  );
}
