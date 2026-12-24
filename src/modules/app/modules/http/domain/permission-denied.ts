/**
 * The server refused the request to this person for their role (403). A refusal with a code of its
 * own (e.g. a suspended account) is about something else, and trying again is not pointless then.
 */
export function isPermissionDenied(error: unknown): boolean {
  const e = error as { status?: number; errorCode?: string } | null | undefined;
  return e?.status === 403 && !e?.errorCode;
}
