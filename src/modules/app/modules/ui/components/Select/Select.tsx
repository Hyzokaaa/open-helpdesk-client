import clsx from "clsx";
import { useState, useRef, useEffect, useCallback, useId } from "react";
import { createPortal } from "react-dom";
import { inputClass } from "../../shared/domain/input-class";
import { Size } from "../../domain/size";
import { useFormInputId } from "../FormInput/form-input-context";
import useTranslation from "@modules/app/i18n/useTranslation";
import { DROPDOWN_MAX_HEIGHT, type DropdownPosition, dropdownPosition } from "./dropdown-position";
import { isListNavigationKey, isTypeaheadKey, moveActive, typeaheadMatch } from "./list-navigation";
import { FLOATING_LAYER_ATTRIBUTE } from "../Sheet/floating-layer";

interface Props<T> {
  options: T[];
  label: (d: T) => string;
  value: (d: T) => boolean;
  onChange?: (v: T) => void;
  placeholder?: string;
  size?: Size;
  disabled?: boolean;
  searchable?: boolean;
  /**
   * What the field is, for screen readers, when no visible <label> names it (a FormInput
   * around it already does). Announced together with the chosen option.
   */
  ariaLabel?: string;
  /** The id of a text that explains the field (a hint or a warning), read after its name and value. */
  describedBy?: string;
}

/** How long typed letters keep adding to the same typeahead search. */
const TYPEAHEAD_RESET_MS = 500;

/**
 * A dropdown that works like a native select: a button that opens a listbox (ARIA "select-only
 * combobox" pattern, with a search box as the combobox when the list is long). The focus stays
 * on the button, or on the search box, and the highlighted option is announced through
 * aria-activedescendant, so the list never needs the focus itself.
 */
export default function Select<T>({
  options,
  label,
  value: isSelected,
  onChange,
  placeholder = "Select...",
  size = "sm",
  disabled = false,
  searchable,
  ariaLabel,
  describedBy,
}: Props<T>) {
  const formId = useFormInputId();
  const { t } = useTranslation();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const nameId = `${baseId}-name`;
  const valueId = `${baseId}-value`;
  const optionId = (i: number) => `${baseId}-option-${i}`;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(-1);
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typeahead = useRef({ query: "", at: 0 });
  const [pos, setPos] = useState<DropdownPosition>({ left: 0, width: 0, maxHeight: DROPDOWN_MAX_HEIGHT });

  const selected = options.find((o) => isSelected(o));
  const showSearch = searchable ?? options.length > 5;

  const filtered = search
    ? options.filter((o) => label(o).toLowerCase().includes(search.toLowerCase()))
    : options;

  const updatePosition = useCallback(() => {
    if (!btnRef.current) return;
    setPos(dropdownPosition(btnRef.current.getBoundingClientRect(), window.innerHeight));
  }, []);

  const openList = (from: "selected" | "first" | "last" = "selected") => {
    const selectedIndex = options.findIndex((o) => isSelected(o));
    if (from === "last") setActive(options.length - 1);
    else if (from === "first" || selectedIndex < 0) setActive(options.length > 0 ? 0 : -1);
    else setActive(selectedIndex);
    setOpen(true);
  };

  /** Closes the list; the focus goes back to the button unless it is moving somewhere else. */
  const closeList = (refocus: boolean) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };

  const choose = (option: T) => {
    onChange?.(option);
    closeList(true);
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    setSearch("");

    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current?.contains(target) ||
        dropRef.current?.contains(target)
      ) return;
      setOpen(false);
    };
    const handleScroll = (e: Event) => {
      if (dropRef.current?.contains(e.target as Node)) return;
      if (!btnRef.current) return;
      const rect = btnRef.current.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        setOpen(false);
        return;
      }
      updatePosition();
    };

    document.addEventListener("mousedown", handleClick);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (open && showSearch) {
      setTimeout(() => searchRef.current?.focus(), 0);
    }
  }, [open, showSearch]);

  // Keeps the highlighted option in view as the keyboard moves through a long list
  useEffect(() => {
    if (!open || active < 0) return;
    document.getElementById(`${baseId}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, baseId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const typing = e.currentTarget === searchRef.current;

    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        openList(e.key === "ArrowUp" ? "last" : "selected");
      }
      return;
    }

    if (e.key === "Escape") {
      // The list owns Escape while it is open: the sheet or modal around it stays open
      e.preventDefault();
      e.stopPropagation();
      closeList(true);
      return;
    }
    if (e.key === "Tab") {
      // The list sits outside the page's tab order (it is portalled to the body), so Tab goes
      // on from the button, as it would from a native select
      closeList(true);
      return;
    }
    const key = e.key;
    if (isListNavigationKey(key)) {
      e.preventDefault();
      setActive((current) => moveActive(key, current, filtered.length));
      return;
    }
    if (e.key === "Enter" || (e.key === " " && !typing)) {
      e.preventDefault();
      if (active >= 0 && active < filtered.length) choose(filtered[active]);
      else closeList(true);
      return;
    }
    // Typed letters filter the list in the search box; without one they jump to a match
    if (!typing && isTypeaheadKey(e)) {
      const now = Date.now();
      const query = now - typeahead.current.at < TYPEAHEAD_RESET_MS ? typeahead.current.query + e.key : e.key;
      typeahead.current = { query, at: now };
      const match = typeaheadMatch(filtered.map(label), query, active);
      if (match >= 0) setActive(match);
    }
  };

  const activeId = open && active >= 0 && active < filtered.length ? optionId(active) : undefined;

  return (
    <div className="relative w-full">
      {ariaLabel && <span id={nameId} hidden>{ariaLabel}</span>}
      <button
        id={formId}
        ref={btnRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={showSearch ? undefined : activeId}
        // With a given name, read as "<name> <chosen option>"; otherwise a <label for> names it
        aria-labelledby={ariaLabel ? `${nameId} ${valueId}` : undefined}
        aria-describedby={describedBy}
        className={clsx(
          inputClass({ size, full: true, disabled }),
          "text-left cursor-pointer flex items-center justify-between",
        )}
        onClick={() => (open ? closeList(false) : openList())}
        onKeyDown={handleKeyDown}
      >
        {/* An option can be an empty string or null ("detect automatically"): only no match shows the placeholder */}
        <span id={valueId} className={selected !== undefined ? "text-body" : "text-subtle"}>
          {selected !== undefined ? label(selected) : placeholder}
        </span>
        <span aria-hidden="true" className="text-subtle text-xs ml-2">▼</span>
      </button>

      {open && createPortal(
        <div
          ref={dropRef}
          {...{ [FLOATING_LAYER_ATTRIBUTE]: "" }}
          className="fixed z-[9999] bg-surface border border-border-input rounded-lg shadow-lg overflow-hidden flex flex-col"
          style={pos}
        >
          {showSearch && (
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={activeId}
              aria-label={ariaLabel ? `${ariaLabel}: ${t("filters.search")}` : t("filters.search")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setActive(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={t("filters.search")}
              className="w-full px-3 py-2 text-sm border-b border-border-input bg-surface text-body outline-none"
            />
          )}
          <div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabel ? undefined : formId}
            className="overflow-auto"
          >
            {filtered.length === 0 ? (
              <p role="presentation" className="px-3 py-2 text-sm text-muted">{t("select.noResults")}</p>
            ) : (
              filtered.map((option, i) => (
                <div
                  key={i}
                  id={optionId(i)}
                  role="option"
                  aria-selected={isSelected(option)}
                  className={clsx(
                    "w-full text-left px-3 py-2 text-sm hover:bg-surface-active transition-colors cursor-pointer text-body",
                    { "bg-surface-active text-primary": isSelected(option) },
                    // The keyboard highlight, distinct from the chosen option
                    { "ring-2 ring-inset ring-primary": i === active },
                  )}
                  // Keeps the focus on the button or the search box while clicking
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => { if (active !== i) setActive(i); }}
                  onClick={() => choose(option)}
                >
                  {label(option)}
                </div>
              ))
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
