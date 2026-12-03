/**
 * A language as the template screens show it: its code and its own name ("ES · español"), so it
 * reads the same whatever the viewer's language and the UI copy never names one.
 */
export function languageLabel(code: string): string {
  let native = code;
  try {
    native = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
  } catch {
    // An engine without DisplayNames: the code alone
  }
  return native === code ? code.toUpperCase() : `${code.toUpperCase()} · ${native}`;
}
