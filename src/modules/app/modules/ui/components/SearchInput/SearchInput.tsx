import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import { MAX_SEARCH_LENGTH } from "@modules/app/domain/core/list-query";

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Names the box for screen readers; the placeholder when not given. */
  label?: string;
  className?: string;
}

/** The search box above a list. The browser's own clear button empties it; Escape too. */
export default function SearchInput({ value, onChange, placeholder, label, className }: Props) {
  return (
    <div className={className ?? "relative w-full sm:max-w-xs"}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true"
        className="w-4 h-4 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
        <circle cx="9" cy="9" r="5.5" />
        <path d="m13.5 13.5 3 3" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape" && value) { e.stopPropagation(); onChange(""); } }}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        maxLength={MAX_SEARCH_LENGTH}
        autoComplete="off"
        spellCheck={false}
        className={inputClass({ size: "sm", full: true, extra: "pl-8" })}
      />
    </div>
  );
}
