import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";

/** What a server field found for the address typed: where it came from, and whether it is only a guess. */
export interface ServerLookupNoteText {
  text: string;
  warning?: boolean;
}

interface Props {
  /** While the lookup runs: what is being looked up, shown with a spinner. */
  searching: string | null;
  note: ServerLookupNoteText | null;
  /** Shown when there is neither, if any. */
  hint?: string;
}

/**
 * The line under a server field that fills itself in (mail servers, a Matrix homeserver): while
 * the lookup runs it says so, then it says where the address came from. The field stays editable
 * all along.
 */
export default function ServerLookupNote({ searching, note, hint }: Props) {
  if (searching) {
    return (
      // A div, not a p: the spinner is a div, which a paragraph cannot hold
      <div className="flex items-center gap-1.5 text-exs text-subtle mt-1" role="status">
        <Spinner width={10} />
        {searching}
      </div>
    );
  }
  if (note) {
    return <p className={`text-exs mt-1 ${note.warning ? "text-amber-700 dark:text-amber-300" : "text-subtle"}`}>{note.text}</p>;
  }
  return hint ? <p className="text-exs text-subtle mt-1">{hint}</p> : null;
}
