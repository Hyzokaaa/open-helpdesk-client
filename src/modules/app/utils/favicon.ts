/** The installation's own icons from index.html (tab icons and the home screen one), kept to put back. */
let defaults: HTMLLinkElement[] | null = null;

const iconLinks = () => [...document.head.querySelectorAll<HTMLLinkElement>("link[rel~='icon'], link[rel='apple-touch-icon']")];

/**
 * Shows a workspace's or installation's own icon in the browser tab and on the home screen
 * (apple-touch-icon, which iOS reads when the page is added), or puts back Open Helpdesk's.
 * Every icon link is replaced: the browser picks among all of them by size and type, so changing
 * only the first (the SVG one, declared image/svg+xml) left the PNG sizes pointing at ours, and a
 * PNG uploaded as the icon declared as SVG. The new links carry no type: the browser reads it.
 */
export function showFavicon(href: string | null): void {
  defaults ??= iconLinks();
  for (const link of iconLinks()) link.remove();
  if (!href) {
    for (const link of defaults) document.head.appendChild(link);
    return;
  }
  for (const rel of ["icon", "apple-touch-icon"]) {
    const link = document.createElement("link");
    link.rel = rel;
    link.href = href;
    document.head.appendChild(link);
  }
}
