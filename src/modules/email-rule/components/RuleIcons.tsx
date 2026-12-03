/** Small icons used only by the email rule editor. */
export function TrashIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

export function WarningIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </svg>
  );
}

/** A square icon button aligned with the controls of its row. */
export function RowIconButton({ label, onClick, children, danger = true, marker }: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
  /** Marks the button (data-row-button) so the editor can move the focus to it after a row goes */
  marker?: string;
}) {
  return (
    <button
      type="button"
      data-row-button={marker}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-md text-subtle transition-colors cursor-pointer ${danger ? "hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" : "hover:text-body hover:bg-surface-hover"}`}
    >
      {children}
    </button>
  );
}
