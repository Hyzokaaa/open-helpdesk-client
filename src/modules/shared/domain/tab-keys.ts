/**
 * The tab a key moves to in a row of tabs (the ARIA tabs pattern): Left/Right step and wrap
 * around, Home/End jump to the ends. Null for any other key, which the tabs leave alone.
 */
export function tabForKey<T>(key: string, tabs: readonly T[], current: T): T | null {
  const i = tabs.indexOf(current);
  if (i < 0 || tabs.length === 0) return null;
  switch (key) {
    case "ArrowRight": return tabs[(i + 1) % tabs.length];
    case "ArrowLeft": return tabs[(i - 1 + tabs.length) % tabs.length];
    case "Home": return tabs[0];
    case "End": return tabs[tabs.length - 1];
    default: return null;
  }
}
