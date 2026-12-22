import { useEffect } from "react";
import useConfig from "@modules/app/hooks/useConfig";
import { showFavicon } from "@modules/app/utils/favicon";

/**
 * Shows the workspace's icon in the browser tab while its portal is open, also on the
 * installation's domain (on its own domain the brand already is the workspace's), and puts the
 * brand's back on leaving. Without an icon the tab keeps the brand's.
 */
export default function usePortalFavicon(icon: string | null | undefined): void {
  const { brandIcon } = useConfig();
  useEffect(() => {
    if (!icon) return;
    showFavicon(icon);
    return () => showFavicon(brandIcon ?? null);
  }, [icon, brandIcon]);
}
