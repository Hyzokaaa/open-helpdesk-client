import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import { FLOATING_LAYER_ATTRIBUTE } from "@modules/app/modules/ui/components/Sheet/floating-layer";
import { type MenuPosition, menuPosition } from "@modules/app/modules/ui/components/ActionMenu/menu-position";
import type { VariableState } from "../../domain/email-templates";

interface Props {
  variables: { name: string; state: VariableState }[];
  onPick: (name: string) => void;
  /** Which field it inserts into, for screen readers. */
  fieldLabel: string;
}

/**
 * "Insert variable": the variables this email can use, the others shown with why not. Arrows move,
 * Escape closes. The menu is portalled to the page, above the fields and the action bar, and opens
 * upwards when there is no room below.
 */
export default function VariableMenu({ variables, onPick, fieldLabel }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<MenuPosition>({ top: 0, right: 0, maxHeight: 0 });

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const height = menuRef.current?.scrollHeight ?? 0;
    setPos(menuPosition(buttonRef.current.getBoundingClientRect(), height, window.innerHeight));
  }, []);

  // Measured before it is painted, so a menu with no room below opens upwards without a flicker
  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button:not([aria-disabled='true'])")?.focus();
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !buttonRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // The page scrolls under a fixed menu: it follows its button, and closes once the button leaves the window
    const follow = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node) || !buttonRef.current) return;
      const rect = buttonRef.current.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) setOpen(false);
      else updatePosition();
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, updatePosition]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    // The menu owns the keyboard: React carries keys from the portal up to the page around the button
    e.stopPropagation();
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    } else if (e.key === "Escape" || e.key === "Tab") {
      // Portalled to the end of the page, so Tab also goes back to the button
      e.preventDefault();
      buttonRef.current?.focus();
      setOpen(false);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t("emailTemplates.insertVariable")}: ${fieldLabel}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
        className="text-xs font-body-semibold px-2.5 py-1 rounded-md border border-primary/30 bg-primary/10 text-primary hover:bg-primary/15 cursor-pointer"
      >
        {t("emailTemplates.insertVariable")}
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={fieldLabel}
          {...{ [FLOATING_LAYER_ATTRIBUTE]: "" }}
          onKeyDown={onKeyDown}
          className="fixed z-50 w-64 max-w-[calc(100vw-32px)] overflow-auto rounded-lg border border-border-input bg-surface shadow-lg p-1"
          style={{ top: pos.top, bottom: pos.bottom, left: pos.right, maxHeight: Math.min(pos.maxHeight || 320, 320), transform: "translateX(-100%)" }}
        >
          {variables.map((v) => {
            const disabled = v.state !== "ok";
            return (
              <button
                key={v.name}
                type="button"
                role="menuitem"
                aria-disabled={disabled || undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { if (disabled) return; onPick(v.name); setOpen(false); }}
                className={clsx(
                  "block w-full text-left rounded-md px-2 py-1.5 text-xs focus:outline-none focus:bg-surface-hover",
                  disabled ? "text-muted cursor-not-allowed" : "text-heading hover:bg-surface-hover cursor-pointer",
                )}
              >
                {t(`emailTemplates.variable.${v.name}` as any)}
                <small className="block text-[11px] text-muted font-mono">
                  {disabled ? t("emailTemplates.variableUnavailable") : `{{${v.name}}}`}
                </small>
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}
