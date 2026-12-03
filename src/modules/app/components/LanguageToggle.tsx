import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import useUser from "@modules/user/hooks/useUser";
import { LOCAL_STORAGE_KEY, LocalStorage } from "@modules/app/domain/core/local-storage";
import { UI_LANGUAGES, browserLanguage, uiLanguageOf } from "@modules/app/i18n/translations";

interface Props {
  /** The button's look where the page has its own (the landing). */
  buttonClassName?: string;
  /** Where the menu opens: under the button, right-aligned, unless the page has no room there (the landing's mobile menu). */
  menuPlacement?: "below-right" | "above-left";
}

/** The language picker of the pages outside the app (login, portal, API docs, landing): every language the app has. */
export default function LanguageToggle({ buttonClassName, menuPlacement = "below-right" }: Props) {
  const { user, setUser } = useUser();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = uiLanguageOf(user?.language || browserLanguage());

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const choose = (next: string) => {
    setOpen(false);
    LocalStorage.set(LOCAL_STORAGE_KEY.LANGUAGE, next);
    if (user) {
      setUser({ ...user, language: next });
    }
    window.dispatchEvent(new Event("languagechange"));
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={current.label}
        title={current.label}
        className={buttonClassName ?? "h-8 px-2 flex items-center justify-center rounded-button border border-border-input bg-surface hover:bg-surface-hover transition-all duration-300 cursor-pointer text-xs font-body-bold text-muted hover:text-body"}
      >
        {current.short}
      </button>
      {open && (
        <div
          role="menu"
          className={clsx(
            "absolute z-50 bg-surface border border-border-input rounded-lg shadow-lg py-1 min-w-[170px] flex flex-col text-left",
            menuPlacement === "above-left" ? "left-0 bottom-full mb-1" : "right-0 top-full mt-1",
          )}
        >
          {UI_LANGUAGES.map((language) => (
            <button
              key={language.code}
              type="button"
              role="menuitemradio"
              aria-checked={language.code === current.code}
              onClick={() => choose(language.code)}
              className={clsx(
                "px-3 py-2 text-sm text-left hover:bg-surface-hover transition-colors cursor-pointer flex items-center gap-2",
                language.code === current.code ? "font-body-semibold text-heading" : "text-body",
              )}
            >
              <span aria-hidden className="w-3 text-primary">{language.code === current.code ? "✓" : ""}</span>
              {language.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
