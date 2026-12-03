import type { WebManifest } from "../domain/web-manifest";

/** The static manifest index.html links, kept to put back. */
let defaultHref: string | null = null;

/**
 * Links the given manifest, written into the link itself, or puts back the static one. A manifest
 * is read when the app is installed or its icon updated, so the link is swapped in place.
 */
export function showWebManifest(manifest: WebManifest | null): void {
  let link = document.head.querySelector<HTMLLinkElement>("link[rel='manifest']");
  if (!link) {
    link = document.createElement("link");
    link.rel = "manifest";
    document.head.appendChild(link);
  }
  defaultHref ??= link.getAttribute("href") ?? "/site.webmanifest";
  link.href = manifest ? `data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifest))}` : defaultHref;
}

/** The size an icon is drawn at, or null when it does not load. */
export function measureIcon(href: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = href;
  });
}
