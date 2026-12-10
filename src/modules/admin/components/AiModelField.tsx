import { useId, useMemo, useState } from "react";
import clsx from "clsx";
import { inputClass } from "@modules/app/modules/ui/shared/domain/input-class";
import { useFormInputId } from "@modules/app/modules/ui/components/FormInput/form-input-context";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import { filterAiModels } from "../domain/ai-settings";
import type { AiModelOption } from "../services/system-ai.service";

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** The provider's models, or null while there is no list. */
  models: AiModelOption[] | null;
  loading: boolean;
  placeholder?: string;
}

/**
 * The model, typed freely, with the provider's own models suggested as it is typed: a name the
 * list lacks (a new model, a server without a list) is still accepted.
 */
export default function AiModelField({ value, onChange, models, loading, placeholder }: Props) {
  const formId = useFormInputId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestions = useMemo(() => (models ? filterAiModels(models, value) : []), [models, value]);
  const showList = open && suggestions.length > 0 && !(suggestions.length === 1 && suggestions[0].id === value);

  const pick = (model: AiModelOption) => {
    onChange(model.id);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (suggestions.length ? (i + step + suggestions.length) % suggestions.length : -1));
    } else if (e.key === "Enter" && showList && active >= 0) {
      e.preventDefault();
      pick(suggestions[active]);
    } else if (e.key === "Escape" && showList) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <input
        id={formId}
        className={inputClass({ size: "sm", full: true, extra: loading ? "pr-8" : undefined })}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {loading && <Spinner width={14} className="absolute right-2.5 top-1/2 -translate-y-1/2" />}
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-border-input bg-surface shadow-lg py-1"
        >
          {suggestions.map((model, i) => (
            <li
              key={model.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // Before the input's blur, so the click lands
              onMouseDown={(e) => { e.preventDefault(); pick(model); }}
              onMouseEnter={() => setActive(i)}
              className={clsx("px-3 py-1.5 cursor-pointer transition-colors", i === active && "bg-surface-active")}
            >
              <p className="text-sm text-body truncate">{model.id}</p>
              {model.name && model.name !== model.id && <p className="text-exs text-muted truncate">{model.name}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
