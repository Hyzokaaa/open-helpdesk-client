import { useEffect, useState } from "react";
import type { ExtensionNavItem } from "./extension-context";

/**
 * The extension's menu items this person sees: those without a condition at once, those with one
 * once it answers yes (a failed answer hides it).
 */
export default function useVisibleNavItems(items: ExtensionNavItem[]): ExtensionNavItem[] {
  const [allowed, setAllowed] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    const conditional = items.filter((item) => item.isVisible);
    Promise.all(conditional.map((item) => item.isVisible!().then((yes) => (yes ? item.path : null)).catch(() => null)))
      .then((paths) => { if (alive) setAllowed(new Set(paths.filter((p): p is string => p !== null))); });
    return () => { alive = false; };
  }, [items]);

  return items.filter((item) => !item.isVisible || allowed.has(item.path));
}
