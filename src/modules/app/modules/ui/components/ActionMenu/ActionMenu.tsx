import { useEffect, useId, useLayoutEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import Tooltip from "../Tooltip/Tooltip";
import { isListNavigationKey, isTypeaheadKey, moveActive, typeaheadMatch } from "../Select/list-navigation";
import { FLOATING_LAYER_ATTRIBUTE } from "../Sheet/floating-layer";
import { type MenuPosition, menuPosition } from "./menu-position";

export interface ActionMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  /** Shown greyed out and not available; `hint` says why, on hover. */
  disabled?: boolean;
  hint?: string;
}

interface Props {
  items: ActionMenuItem[];
  /** While something it started is still running: the menu cannot be opened. */
  disabled?: boolean;
  /** The button only shows "⋯", so screen readers need its name; pass it in the viewer's language. */
  label?: string;
}

/**
 * A "⋯" button that opens a menu of actions (ARIA menu button pattern): the arrows, Home and
 * End move through the items, a letter jumps to the item starting with it, Enter or Space runs
 * it, and Escape or Tab closes the menu with the focus back on the button.
 */
export default function ActionMenu({ items, disabled = false, label = "More actions" }: Props) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  // Which item takes the focus once the menu is on screen
  const initialFocus = useRef<"first" | "last">("first");
  const [pos, setPos] = useState<MenuPosition>({ top: 0, right: 0, maxHeight: 0 });

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    // Before the menu is measured it is assumed to fit below; the layout effect corrects it
    const height = menuRef.current?.scrollHeight ?? 0;
    setPos(menuPosition(buttonRef.current.getBoundingClientRect(), height, window.innerHeight));
  }, []);

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }, []);

  // Measured before it is painted, so a menu with no room below opens upwards without a flicker
  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const index = moveActive(initialFocus.current === "last" ? "End" : "Home", -1, items.length);
    itemRefs.current[index]?.focus();
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;

    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) return;
      setOpen(false);
    };

    const handleScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (!buttonRef.current) return;
      const rect = buttonRef.current.getBoundingClientRect();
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

  const openMenu = (focus: "first" | "last") => {
    initialFocus.current = focus;
    setOpen(true);
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) close(false);
    else openMenu("first");
  };

  const handleButtonKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      // Rows are often clickable or keyboard-driven themselves; the menu keeps these keys
      e.preventDefault();
      e.stopPropagation();
      openMenu(e.key === "ArrowUp" ? "last" : "first");
    }
  };

  const run = (item: ActionMenuItem) => {
    // The focus goes back to the button first, so a sheet or modal the item opens returns it
    // there when it closes, instead of to a menu item that no longer exists
    close(true);
    item.onClick();
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const current = itemRefs.current.findIndex((el) => el === document.activeElement);
    const key = e.key;
    if (key === "Tab") {
      // The menu is portalled to the end of the page, so Tab goes on from the button instead
      close(true);
      return;
    }
    // The menu owns the keyboard while it is open: React carries keys from the portal up to
    // the row or sheet around the button, and Escape there would close the whole sheet
    e.stopPropagation();
    if (key === "Escape") {
      e.preventDefault();
      close(true);
      return;
    }
    if (isListNavigationKey(key)) {
      e.preventDefault();
      itemRefs.current[moveActive(key, current, items.length, { wrap: true })]?.focus();
      return;
    }
    if ((key === "Enter" || key === " ") && current >= 0 && items[current].disabled) {
      // Greyed-out items can be reached, to hear why they are not available, but not run
      e.preventDefault();
      return;
    }
    if (isTypeaheadKey(e)) {
      const match = typeaheadMatch(items.map((item) => item.label), key, current);
      if (match >= 0) itemRefs.current[match]?.focus();
    }
  };

  if (items.length === 0) return null;

  const itemClass = "w-full text-left px-3 py-1.5 text-xs font-body-medium whitespace-nowrap outline-none focus-visible:bg-surface-hover";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        onKeyDown={handleButtonKeyDown}
        disabled={disabled}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="w-8 h-8 flex items-center justify-center rounded-lg text-muted hover:text-heading hover:bg-surface-hover transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
      >
        <span aria-hidden="true">⋯</span>
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          {...{ [FLOATING_LAYER_ATTRIBUTE]: "" }}
          onKeyDown={handleMenuKeyDown}
          className="fixed z-50 bg-surface border border-border-input rounded-lg shadow-lg py-1 min-w-[140px] flex flex-col overflow-auto"
          style={{ top: pos.top, bottom: pos.bottom, left: pos.right, maxHeight: pos.maxHeight || undefined, transform: "translateX(-100%)" }}
        >
          {items.map((item, i) => (
            item.disabled ? (
              // Greyed out; the reason shows on hover, behind the "?" next to it
              <Tooltip key={item.label} text={item.hint ?? ""} className="w-full">
                <div
                  ref={(el) => { itemRefs.current[i] = el; }}
                  role="menuitem"
                  tabIndex={-1}
                  aria-disabled="true"
                  aria-description={item.hint}
                  title={item.hint ? undefined : item.label}
                  className={clsx(itemClass, "flex items-center justify-between gap-3 cursor-not-allowed")}
                >
                  <span className="text-muted opacity-60">{item.label}</span>
                  {item.hint && (
                    <span aria-hidden="true" className="w-3.5 h-3.5 rounded-full border border-subtle text-subtle text-[9px] flex items-center justify-center select-none">?</span>
                  )}
                </div>
              </Tooltip>
            ) : (
              <button
                key={item.label}
                ref={(el) => { itemRefs.current[i] = el; }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  run(item);
                }}
                className={clsx(
                  itemClass,
                  "transition-colors cursor-pointer",
                  item.danger
                    ? "text-danger hover:bg-danger-hover focus-visible:bg-danger-hover"
                    : "text-secondary-text hover:bg-surface-hover",
                )}
              >
                {item.label}
              </button>
            )
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
