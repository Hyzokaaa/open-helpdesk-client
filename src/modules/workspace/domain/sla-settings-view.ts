/** What the SLA settings show: nothing while loading, the error, or the form. */
export type SlaSettingsView = "loading" | "load-error" | "form";

/**
 * The form only once the saved policy was read: shown empty after a failed read, saving it would
 * replace a policy nobody saw.
 */
export function slaSettingsView(state: { loading: boolean; loadFailed: boolean }): SlaSettingsView {
  if (state.loading) return "loading";
  if (state.loadFailed) return "load-error";
  return "form";
}
