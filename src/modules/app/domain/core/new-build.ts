/**
 * A tab opened before a deployment keeps running the previous build: moving between screens never
 * loads the page again, and a screen it already opened does not fail the way a missing one does
 * (stale-build.ts). So the tab looks now and then at the installation's index.html, asking past
 * every cache, and when its main script is not the one this page runs, the next change of screen
 * loads the page in full. Nothing is shown and nothing being written is cut: the person was
 * leaving that screen anyway.
 */
const CHECK_EVERY_MS = 5 * 60_000;
// The build this tab already reloaded for: if the page it got still runs another one (a cache in
// between that serves the page an older copy), it does not reload again for the same build
const RELOADED_FOR = "ohd_reloaded_for_build";

export interface NewBuildTab {
  /** The main script of the build this page runs, or null when it cannot tell (development). */
  runningEntry(): string | null;
  /** index.html as the installation serves it now, past every cache. */
  fetchIndex(): Promise<string>;
  storage: Pick<Storage, "getItem" | "setItem">;
  reload(): void;
  now(): number;
}

/** The main script an index.html loads: the module script Vite writes. */
export function entryScriptOf(html: string): string | null {
  for (const tag of html.match(/<script\b[^>]*>/gi) ?? []) {
    if (!/\btype\s*=\s*["']module["']/i.test(tag)) continue;
    const src = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (src) return src[1];
  }
  return null;
}

export class NewBuildWatch {
  // The page has just loaded the build it runs: the first look is due a while later
  private lastCheck: number;
  private checking = false;
  private found: string | null = null;

  constructor(private readonly tab: NewBuildTab) {
    this.lastCheck = tab.now();
  }

  /** Looks for a new build unless it looked a moment ago; never throws. */
  async check(): Promise<void> {
    const running = this.tab.runningEntry();
    if (!running || this.found || this.checking) return;
    const now = this.tab.now();
    if (now - this.lastCheck < CHECK_EVERY_MS) return;
    this.lastCheck = now;
    this.checking = true;
    try {
      const served = entryScriptOf(await this.tab.fetchIndex());
      if (!served || served === running) return;
      if (this.read(RELOADED_FOR) === served) return;
      this.found = served;
    } catch {
      // Offline or the server restarting: the next check will tell
    } finally {
      this.checking = false;
    }
  }

  /** Called when the screen changes: loads the page in full if a new build was found; says whether. */
  reloadIfNewBuild(): boolean {
    if (!this.found) return false;
    try {
      this.tab.storage.setItem(RELOADED_FOR, this.found);
    } catch {
      return false;
    }
    this.tab.reload();
    return true;
  }

  private read(key: string): string | null {
    try {
      return this.tab.storage.getItem(key);
    } catch {
      return null;
    }
  }
}

export function browserNewBuildTab(): NewBuildTab {
  return {
    runningEntry: () =>
      import.meta.env.DEV ? null : document.querySelector('script[type="module"][src]')?.getAttribute("src") ?? null,
    fetchIndex: async () => {
      const response = await fetch("/index.html", { cache: "no-store" });
      if (!response.ok) throw new Error(`index.html: ${response.status}`);
      return response.text();
    },
    storage: window.sessionStorage,
    reload: () => window.location.reload(),
    now: () => Date.now(),
  };
}
