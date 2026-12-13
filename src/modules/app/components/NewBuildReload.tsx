import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { browserNewBuildTab, NewBuildWatch } from "@modules/app/domain/core/new-build";

/**
 * Loads the page in full on the first change of screen after a deployment (new-build.ts). Mounted
 * once inside the router; renders nothing. Looks for a new build when the tab comes back into view
 * and when the screen changes, at most every few minutes.
 */
export default function NewBuildReload() {
  const { pathname } = useLocation();
  const watch = useRef<NewBuildWatch | null>(null);
  const firstPath = useRef(pathname);

  useEffect(() => {
    watch.current ??= new NewBuildWatch(browserNewBuildTab());
    const onVisible = () => {
      if (document.visibilityState === "visible") void watch.current?.check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = pathname;
    if (watch.current?.reloadIfNewBuild()) return;
    void watch.current?.check();
  }, [pathname]);

  return null;
}
