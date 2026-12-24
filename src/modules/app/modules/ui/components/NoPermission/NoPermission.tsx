interface Props {
  /** What the person may not see, in their language ("You don't have permission to view…"). */
  message: string;
}

/**
 * Where a page would show what it loaded, when the server refused it to this person for their role:
 * says so instead of an empty list (and with nothing to try again).
 */
export default function NoPermission({ message }: Props) {
  return (
    <div className="text-center py-12">
      <p className="text-sm text-muted">{message}</p>
    </div>
  );
}
