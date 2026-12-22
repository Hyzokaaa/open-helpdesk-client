/** A failed response, as an extension sees it. */
export interface HttpErrorInfo {
  status: number;
  /** The response body (JSON as sent by the server). */
  data: Record<string, unknown> | undefined;
  /** The request's path, relative to the API (e.g. "/portal/tickets/…"). */
  url: string | undefined;
  method: string | undefined;
  /** The caller asked not to be told (no toasts). */
  silent: boolean;
}

/** Returns true when it told the person about the error, so the caller does not tell them again. */
export type HttpErrorHandler = (error: HttpErrorInfo) => boolean;

const handlers: HttpErrorHandler[] = [];

/**
 * Lets a product built on the core (the cloud) explain errors of its own, such as an account that
 * cannot write for now. Returns a function that removes the handler.
 */
export function registerHttpErrorHandler(handler: HttpErrorHandler): () => void {
  handlers.push(handler);
  return () => {
    const index = handlers.indexOf(handler);
    if (index >= 0) handlers.splice(index, 1);
  };
}

/** Whether any registered handler told the person; a handler that throws counts as not. */
export function runHttpErrorHandlers(error: HttpErrorInfo): boolean {
  let told = false;
  for (const handler of handlers) {
    try {
      if (handler(error)) told = true;
    } catch {
      // An extension's mistake must not hide the error from the caller
    }
  }
  return told;
}
