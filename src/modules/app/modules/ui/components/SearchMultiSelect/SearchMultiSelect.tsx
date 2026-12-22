import { forwardRef, ReactNode, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import useDebouncedValue from "@modules/app/hooks/useDebouncedValue";
import { FLOATING_LAYER_ATTRIBUTE } from "../Sheet/floating-layer";

export interface SearchMultiSelectHandle {
  focus: () => void;
}

/** What the list's foot is told, to say "type for more" or "nobody matches" as fits. */
export interface SearchMultiSelectState<T> {
  query: string;
  loading: boolean;
  results: T[];
}

interface Props<T> {
  /** Chosen, in the order they were added. */
  value: T[];
  onChange: (items: T[]) => void;
  /** What matches the text typed ("" when nothing is typed: the first ones). */
  search: (query: string) => Promise<T[]>;
  /** How long to wait after typing before searching (0: at once, for a list already at hand). */
  debounceMs?: number;
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  /** One suggestion of the list, beside its tick. */
  renderOption: (item: T) => ReactNode;
  /** Shown but not choosable (it says why itself); one already chosen can always be taken off. */
  isDisabled?: (item: T) => boolean;
  /** A chosen one to be warned about (no longer what it should be), with why. */
  chipWarning?: (item: T) => string | null;
  /** What the field is (its accessible name and the list's). */
  label: string;
  placeholder: string;
  /** Accessible name of the chosen ones. */
  chosenLabel: string;
  /** Announced on choosing and taking out, with {name}. */
  addedText: string;
  removedText: string;
  /** Accessible name of a chip's ✕, with {name}. */
  removeText: string;
  /** Under the list: notes and links, given what the search found. */
  footer?: (state: SearchMultiSelectState<T>) => ReactNode;
}

/**
 * Picks several things with a search, as chips (agents, teams…). Opening it lists the first ones and
 * typing narrows them, so any number of them works the same. The list stays open while choosing;
 * Enter ticks or unticks, Backspace in the empty search takes out the last chip, Esc closes.
 */
function SearchMultiSelectInner<T>(
  { value, onChange, search, debounceMs = 250, getId, getLabel, renderOption, isDisabled, chipWarning, label, placeholder, chosenLabel, addedText, removedText, removeText, footer }: Props<T>,
  ref: React.ForwardedRef<SearchMultiSelectHandle>,
) {
  const { t } = useTranslation();
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [announce, setAnnounce] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number }>({ left: 0, width: 0, top: 0, maxHeight: 320 });
  useImperativeHandle(ref, () => ({ focus: () => { inputRef.current?.focus(); setOpen(true); } }));

  useEffect(() => {
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || dropRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // The list is drawn over the page, outside the sheet that scrolls (it would be cut there):
  // below the field, or above it when there is more room there; never taller than the window
  const place = useCallback(() => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return;
    const gap = 4, margin = 8, wanted = 320;
    const below = window.innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const up = below < Math.min(wanted, 200) && above > below;
    setPos(up
      ? { left: rect.left, width: rect.width, bottom: window.innerHeight - rect.top + gap, maxHeight: Math.min(wanted, above) }
      : { left: rect.left, width: rect.width, top: rect.bottom + gap, maxHeight: Math.min(wanted, Math.max(below, 120)) });
  }, []);

  useLayoutEffect(() => { if (open) place(); }, [open, place, value.length]);
  useEffect(() => {
    if (!open) return;
    const onScroll = (e: Event) => { if (!dropRef.current?.contains(e.target as Node)) place(); };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", place); };
  }, [open, place]);

  // Asked when typing pauses; a late answer to an older search is dropped
  const debounced = useDebouncedValue(query.trim(), debounceMs);
  const searched = debounceMs > 0 ? debounced : query.trim();
  const [found, setFound] = useState<{ query: string; results: T[] } | null>(null);
  useEffect(() => {
    if (!open) return;
    let current = true;
    search(searched)
      .then((results) => { if (current) setFound({ query: searched, results }); })
      .catch(() => { if (current) setFound({ query: searched, results: [] }); });
    return () => { current = false; };
    // The search function may be recreated on each render; what is typed drives it
  }, [open, searched]);
  const loading = !found || found.query !== query.trim();
  const results = found?.results ?? [];
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));
  const optionId = (i: number) => `${id}-opt-${i}`;
  const isChosen = (item: T) => value.some((v) => getId(v) === getId(item));

  const toggle = (item: T) => {
    const name = getLabel(item);
    if (isChosen(item)) {
      onChange(value.filter((v) => getId(v) !== getId(item)));
      setAnnounce(removedText.replace("{name}", name));
    } else {
      if (isDisabled?.(item)) return;
      onChange([...value, item]);
      setAnnounce(addedText.replace("{name}", name));
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (results.length) setActive((i) => (Math.min(i, results.length - 1) + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (e.key === "Enter") {
      if (open && results[activeIndex]) { e.preventDefault(); toggle(results[activeIndex]); }
    } else if (e.key === "Backspace" && !query && value.length) {
      toggle(value[value.length - 1]);
    } else if (e.key === "Escape" && open) {
      // The first Esc closes the list; the next one reaches the sheet
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <div
        ref={boxRef}
        className={clsx(
          "flex flex-wrap items-center gap-1.5 min-h-10 px-2 py-1.5 rounded-input border bg-surface transition-colors",
          open ? "border-primary-400" : "border-border-input",
        )}
        onClick={() => { inputRef.current?.focus(); setOpen(true); }}
      >
        {value.length > 0 && (
          <ul aria-label={chosenLabel} className="contents">
            {value.map((item) => {
              const name = getLabel(item);
              const warning = chipWarning?.(item) ?? null;
              return (
                <li key={getId(item)} className={clsx(
                  "inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full text-xs border",
                  warning ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800" : "bg-surface-active text-primary border-primary/20",
                )}>
                  <span title={warning ?? undefined}>{name}</span>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); toggle(item); }}
                    aria-label={removeText.replace("{name}", name)}
                    className="w-6 h-6 -my-1 flex items-center justify-center rounded-full hover:text-red-500 cursor-pointer"
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <input
          ref={inputRef}
          id={`${id}-input`}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          aria-activedescendant={open && results.length ? optionId(activeIndex) : undefined}
          aria-label={label}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
          // Not on focus: a sheet that focuses it on opening would cover itself with the list. A click, typing or the arrows open it
          onKeyDown={onKeyDown}
          placeholder={value.length ? "" : placeholder}
          className="flex-1 min-w-[8rem] bg-transparent text-sm text-body placeholder:text-muted focus:outline-none py-0.5"
        />
      </div>
      <p role="status" aria-live="polite" className="sr-only">{announce}</p>

      {open && createPortal(
        <div
          ref={dropRef}
          {...{ [FLOATING_LAYER_ATTRIBUTE]: "" }}
          style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
          className="fixed z-[9999] flex flex-col bg-surface border border-border-input rounded-lg shadow-lg overflow-hidden"
        >
          <ul id={`${id}-listbox`} role="listbox" aria-multiselectable="true" aria-label={label} className="flex-1 min-h-0 overflow-y-auto py-1">
            {results.length === 0 && (
              <li className="px-3 py-2 text-xs text-muted">{t(loading ? "userLookup.searching" : "departments.noMatch")}</li>
            )}
            {results.map((item, i) => {
              const selected = isChosen(item);
              const disabled = !selected && !!isDisabled?.(item);
              return (
                <li
                  key={getId(item)}
                  id={optionId(i)}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={disabled || undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggle(item)}
                  onMouseEnter={() => setActive(i)}
                  className={clsx("flex items-center gap-2 px-3 py-1.5", disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer", i === activeIndex && "bg-surface-hover")}
                >
                  <span aria-hidden="true" className={clsx(
                    "w-3.5 h-3.5 rounded-sm border shrink-0 flex items-center justify-center text-[10px]",
                    selected ? "bg-primary-600 border-primary-600 text-on-primary" : "border-border-input",
                  )}>{selected && "✓"}</span>
                  {renderOption(item)}
                </li>
              );
            })}
          </ul>
          {footer && (
            <div className="shrink-0 border-t border-border-card px-3 py-2 space-y-1.5 text-xs empty:hidden">
              {footer({ query: query.trim(), loading, results })}
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

const SearchMultiSelect = forwardRef(SearchMultiSelectInner) as <T>(
  props: Props<T> & { ref?: React.Ref<SearchMultiSelectHandle> },
) => ReturnType<typeof SearchMultiSelectInner>;

export default SearchMultiSelect;
