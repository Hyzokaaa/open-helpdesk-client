import type { TranslationKey } from "@modules/app/i18n/translations";

/**
 * The connection errors a mailbox keeps (receiving, sending, the copy to Sent) arrive as the mail
 * library wrote them ("connect ECONNREFUSED 127.0.0.1:1143"). The common ones are said in plain
 * words, with the server's own text kept small underneath for whoever has to look further.
 */
export type MailErrorKind = "unreachable" | "host-not-found" | "certificate" | "auth";

export interface MailErrorCause {
  kind: MailErrorKind;
  /** "host:port" (or the host alone) when the error names it */
  server: string | null;
}

// "connect ECONNREFUSED 127.0.0.1:1143", "connect ETIMEDOUT ::1:993": the server is the last word, its port after the last colon
const UNREACHABLE = /\b(ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)\b(?:\s+(\S+:\d+))?/;
const NOT_FOUND = /\b(ENOTFOUND|EAI_AGAIN)\b(?:\s+(\S+))?/;
const CERTIFICATE = /certificate|self[- ]signed|UNABLE_TO_VERIFY_LEAF_SIGNATURE|DEPTH_ZERO_SELF_SIGNED_CERT|CERT_HAS_EXPIRED|ERR_TLS_CERT/i;
// IMAP says AUTHENTICATIONFAILED or "Invalid credentials"; SMTP answers 535
const AUTH = /invalid credentials|authenticationfailed|authentication failed|invalid login|login failed|\b535\b/i;

/** What a raw error is about, or null when it is none of the common ones. */
export function mailErrorCause(raw: string | null | undefined): MailErrorCause | null {
  const error = raw?.trim();
  if (!error) return null;
  const unreachable = UNREACHABLE.exec(error);
  if (unreachable) return { kind: "unreachable", server: unreachable[2] ?? null };
  const notFound = NOT_FOUND.exec(error);
  if (notFound) return { kind: "host-not-found", server: notFound[2] ?? null };
  if (CERTIFICATE.test(error)) return { kind: "certificate", server: null };
  if (AUTH.test(error)) return { kind: "auth", server: null };
  return null;
}

/** A failure line as shown: plain words, and the raw text as the detail (none when it could not be explained). */
export interface MailErrorText {
  text: string;
  detail: string | null;
}

/**
 * The plain words for a raw error of the IMAP (receiving, copies to Sent) or SMTP (sending) server.
 * An error it does not know is shown as it came, with no detail under it.
 */
export function mailErrorText(raw: string, protocol: "imap" | "smtp", t: (key: TranslationKey) => string): MailErrorText {
  const cause = mailErrorCause(raw);
  if (!cause) return { text: raw, detail: null };
  const words = cause.kind === "unreachable" ? t(`mailError.unreachable.${protocol}`)
    : cause.kind === "host-not-found" ? t("mailError.hostNotFound")
      : cause.kind === "certificate" ? t("mailError.certificate")
        : t("mailError.auth");
  return { text: cause.server ? `${words} (${cause.server})` : words, detail: raw };
}
