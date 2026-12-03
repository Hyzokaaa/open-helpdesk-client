/** The name the static manifest (public/site.webmanifest) installs the app with. */
export const DEFAULT_APP_TITLE = "Open Helpdesk";

const SHORT_NAME_MAX = 12;

const ICON_TYPES: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export interface WebManifestIcon {
  src: string;
  sizes: string;
  type?: string;
}

export interface WebManifest {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: "standalone";
  background_color: string;
  theme_color: string;
  icons: WebManifestIcon[];
}

/** What is known of the brand icon: its stable address, its type and the size it was drawn at. */
export interface BrandIcon {
  url: string;
  type: string | null;
  width: number;
  height: number;
}

/** The type of an icon from its stored file's extension, ignoring a signed link's query. */
export function iconTypeOf(href: string): string | null {
  const path = href.split(/[?#]/)[0];
  const extension = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
  return extension ? ICON_TYPES[extension] ?? null : null;
}

/**
 * An icon as the manifest declares it. Browsers only take an icon whose declared size is real: an
 * SVG is any size, an image is the size it was drawn at. One smaller than 144 px, or not square,
 * is still the brand's: the browser then just does not offer to install the app.
 */
function manifestIcon(icon: BrandIcon): WebManifestIcon {
  const sizes = icon.type === "image/svg+xml" ? "any" : `${icon.width}x${icon.height}`;
  return icon.type ? { src: icon.url, sizes, type: icon.type } : { src: icon.url, sizes };
}

/**
 * The manifest an address installs the app with when it has a brand of its own (a workspace's
 * custom domain, or an installation with its own name or icon); null when it is Open Helpdesk's
 * and the static one already says it. Built in the page, so every address is absolute: the page
 * gives the manifest no address to resolve against. The icon is the API's stable address, never
 * a signed link, which expires while an installed app keeps asking for it.
 */
export function brandWebManifest(props: {
  title: string;
  shortTitle: string;
  icon: BrandIcon | null;
  origin: string;
  themeColor: string;
}): WebManifest | null {
  if (!props.icon && props.title === DEFAULT_APP_TITLE) return null;
  const icons = props.icon
    ? [manifestIcon(props.icon)]
    : [192, 512].map((size) => ({ src: `${props.origin}/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" }));
  return {
    name: props.title,
    short_name: props.title.length <= SHORT_NAME_MAX ? props.title : props.shortTitle,
    start_url: `${props.origin}/`,
    scope: `${props.origin}/`,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: props.themeColor,
    icons,
  };
}

/** The API's stable address of the icon the given host shows. */
export function brandIconUrl(apiUrl: string, pageUrl: string, host: string): string {
  const base = new URL(apiUrl.replace(/\/?$/, "/"), pageUrl);
  return new URL(`branding/icon?host=${encodeURIComponent(host)}`, base).href;
}
