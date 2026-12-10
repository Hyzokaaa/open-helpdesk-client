import { EMPTY_TABLE_LAYOUT, isCustomized, type TableLayout } from "./table-layout";
import { fetchTableLayouts, resetTableLayout, saveTableLayout } from "../services/table-layout.service";

/** Waits this long after the last change before saving, so dragging a border is one request. */
const SAVE_DELAY_MS = 600;

type Listener = () => void;

/**
 * The signed-in person's table layouts, loaded once and shared by every table. Changes show at
 * once and are saved a moment later; a failed save keeps the change on screen until the next load.
 */
class TableLayoutStore {
  private userId: string | null = null;
  private layouts = new Map<string, TableLayout>();
  private loading: Promise<void> | null = null;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private listeners = new Set<Listener>();

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Loads the layouts of this person, once; another person signing in starts over. */
  load(userId: string | null): void {
    if (userId === this.userId && (this.loading || userId === null)) return;
    this.flush();
    this.userId = userId;
    this.layouts = new Map();
    this.loading = null;
    if (!userId) return this.emit();
    this.loading = fetchTableLayouts()
      .then((list) => {
        if (this.userId !== userId) return;
        // A change made while loading wins over what was saved before
        for (const saved of list) {
          if (!this.layouts.has(saved.tableKey)) {
            this.layouts.set(saved.tableKey, { order: saved.order ?? [], widths: saved.widths ?? {}, hidden: saved.hidden ?? [] });
          }
        }
        this.emit();
      })
      .catch(() => {});
  }

  get(tableKey: string): TableLayout {
    return this.layouts.get(tableKey) ?? EMPTY_TABLE_LAYOUT;
  }

  set(tableKey: string, layout: TableLayout): void {
    this.layouts.set(tableKey, layout);
    this.emit();
    if (!this.userId) return;
    clearTimeout(this.timers.get(tableKey));
    this.timers.set(tableKey, setTimeout(() => this.persist(tableKey), SAVE_DELAY_MS));
  }

  reset(tableKey: string): void {
    clearTimeout(this.timers.get(tableKey));
    this.timers.delete(tableKey);
    this.layouts.delete(tableKey);
    this.emit();
    if (this.userId) resetTableLayout(tableKey).catch(() => {});
  }

  /** Saves at once what is still waiting (before another person signs in, or the page closes). */
  flush(): void {
    for (const tableKey of [...this.timers.keys()]) this.persist(tableKey);
  }

  private persist(tableKey: string): void {
    clearTimeout(this.timers.get(tableKey));
    this.timers.delete(tableKey);
    const layout = this.layouts.get(tableKey);
    if (!layout) return;
    const request = isCustomized(layout) ? saveTableLayout(tableKey, layout) : resetTableLayout(tableKey);
    request.catch(() => {});
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

export const tableLayoutStore = new TableLayoutStore();
