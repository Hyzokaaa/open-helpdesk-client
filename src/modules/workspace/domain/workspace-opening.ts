import type { HttpResponseError } from "@modules/app/modules/http/domain/http";

/** The server's answer when the person has to agree to something before a workspace is created or restored. */
export function asksToConfirm(error: unknown): boolean {
  return (error as HttpResponseError | undefined)?.errorCode === "WORKSPACE_CONFIRMATION_REQUIRED";
}
