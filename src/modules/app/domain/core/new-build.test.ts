import { describe, expect, it, vi } from "vitest";
import { entryScriptOf, NewBuildWatch, type NewBuildTab } from "./new-build";

const page = (entry: string) =>
  `<!doctype html><html><head><script type="application/ld+json">{}</script>` +
  `<script type="module" crossorigin src="${entry}"></script><link rel="stylesheet" href="/assets/index.css"></head>` +
  `<body><div id="root"></div></body></html>`;

const MINUTES = 60_000;

function tab(options: { running?: string | null; served?: string | (() => Promise<string>); stored?: Record<string, string> } = {}) {
  let time = 1_000_000;
  const stored = new Map(Object.entries(options.stored ?? {}));
  const served = options.served ?? "/assets/index-old.js";
  const fake = {
    runningEntry: () => (options.running === undefined ? "/assets/index-old.js" : options.running),
    fetchIndex: vi.fn(typeof served === "string" ? async () => page(served) : served),
    storage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
    reload: vi.fn(),
    now: () => time,
  } satisfies NewBuildTab;
  return { fake, stored, later: (ms: number) => (time += ms) };
}

describe("entryScriptOf", () => {
  it("finds the main script Vite writes, whatever the order of its attributes", () => {
    expect(entryScriptOf(page("/assets/index-Ab12.js"))).toBe("/assets/index-Ab12.js");
    expect(entryScriptOf(`<script src='/assets/x.js' type='module'></script>`)).toBe("/assets/x.js");
  });

  it("ignores scripts that are not the module one", () => {
    expect(entryScriptOf(`<script src="/matomo.js"></script>`)).toBeNull();
  });
});

describe("NewBuildWatch", () => {
  it("loads the page in full on the next change of screen once the installation serves a new build", async () => {
    const { fake, stored, later } = tab({ served: "/assets/index-new.js" });
    const watch = new NewBuildWatch(fake);
    later(5 * MINUTES);
    await watch.check();
    expect(watch.reloadIfNewBuild()).toBe(true);
    expect(fake.reload).toHaveBeenCalledOnce();
    expect(stored.get("ohd_reloaded_for_build")).toBe("/assets/index-new.js");
  });

  it("does nothing while the build is the same one", async () => {
    const { fake, later } = tab();
    const watch = new NewBuildWatch(fake);
    later(5 * MINUTES);
    await watch.check();
    expect(watch.reloadIfNewBuild()).toBe(false);
    expect(fake.reload).not.toHaveBeenCalled();
  });

  it("does not ask right after the page loaded, nor more than once every few minutes", async () => {
    const { fake, later } = tab();
    const watch = new NewBuildWatch(fake);
    await watch.check();
    expect(fake.fetchIndex).not.toHaveBeenCalled();
    later(5 * MINUTES);
    await watch.check();
    later(MINUTES);
    await watch.check();
    expect(fake.fetchIndex).toHaveBeenCalledOnce();
  });

  it("does not reload again for a build it already reloaded for (a cache in between kept the old page)", async () => {
    const { fake, later } = tab({ served: "/assets/index-new.js", stored: { ohd_reloaded_for_build: "/assets/index-new.js" } });
    const watch = new NewBuildWatch(fake);
    later(5 * MINUTES);
    await watch.check();
    expect(watch.reloadIfNewBuild()).toBe(false);
  });

  it("keeps working when the installation cannot be reached, and tells on a later check", async () => {
    let online = false;
    const { fake, later } = tab({
      served: async () => {
        if (!online) throw new TypeError("Failed to fetch");
        return page("/assets/index-new.js");
      },
    });
    const watch = new NewBuildWatch(fake);
    later(5 * MINUTES);
    await watch.check();
    expect(watch.reloadIfNewBuild()).toBe(false);
    online = true;
    later(5 * MINUTES);
    await watch.check();
    expect(watch.reloadIfNewBuild()).toBe(true);
  });

  it("never looks in development, where there is no built main script", async () => {
    const { fake, later } = tab({ running: null });
    const watch = new NewBuildWatch(fake);
    later(5 * MINUTES);
    await watch.check();
    expect(fake.fetchIndex).not.toHaveBeenCalled();
  });
});
