import { useId } from "react";
import { FormInputContext } from "@modules/app/modules/ui/components/FormInput/form-input-context";

interface Props {
  label: string;
  control?: boolean;
  children: React.ReactNode;
}

export default function PropertyRow({ label, control, children }: Props) {
  const id = useId();

  return (
    <div className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 py-2">
      {control ? (
        <label htmlFor={id} className="text-sm text-muted font-body-medium">
          {label}
        </label>
      ) : (
        <span className="text-sm text-muted font-body-medium">{label}</span>
      )}
      {/* Values line up on the right edge, apart from the controls, which take the whole width while editing */}
      <div className={control ? "min-w-0 text-sm" : "min-w-0 text-sm flex justify-end text-right"}>
        {control ? (
          <FormInputContext.Provider value={id}>{children}</FormInputContext.Provider>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
