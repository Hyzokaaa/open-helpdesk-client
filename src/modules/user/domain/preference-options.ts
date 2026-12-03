/**
 * The choices of a person's preferences, shared by their own Preferences page and by the admins
 * who edit them: time zones with their offset, date formats and themes.
 */

function timezoneOffset(tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(new Date());
    return (parts.find((p) => p.type === "timeZoneName")?.value ?? "").replace("GMT", "UTC");
  } catch {
    return "";
  }
}

export const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export interface TimezoneOption {
  code: string;
  label: string;
}

/** "auto" (the browser's zone, named) first, then every zone the browser knows with its offset. */
/** `ownDevice`: "Auto" names this browser's zone; for someone else's preferences it cannot be known. */
export function buildTimezoneOptions(autoLabel: string, ownDevice = true): TimezoneOption[] {
  const options: TimezoneOption[] = [{ code: "auto", label: ownDevice ? `${autoLabel} — ${browserTimezone}` : autoLabel }];
  for (const tz of Intl.supportedValuesOf("timeZone")) options.push({ code: tz, label: `${tz} (${timezoneOffset(tz)})` });
  return options;
}

export const THEMES = [
  { code: "system", labelKey: "settings.themeSystem" },
  { code: "light", labelKey: "settings.themeLight" },
  { code: "light-border", labelKey: "settings.themeLightBorder" },
  { code: "dark", labelKey: "settings.themeDark" },
  { code: "dark-deep", labelKey: "settings.themeDarkDeep" },
] as const;

export const DATE_FORMATS = [
  { code: "DD/MM/YYYY", labelKey: "preferences.dateFormatDD" },
  { code: "MM/DD/YYYY", labelKey: "preferences.dateFormatMM" },
  { code: "YYYY-MM-DD", labelKey: "preferences.dateFormatISO" },
] as const;

/** A person's own preferences, as admins read and change them. */
export interface PreferenceValues {
  language: string;
  timezone: string;
  dateFormat: string;
  /** null: each workspace's choice */
  ticketOpenMode: string | null;
}
