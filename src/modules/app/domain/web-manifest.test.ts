import { describe, expect, it } from "vitest";
import { brandIconUrl, brandWebManifest, iconTypeOf } from "./web-manifest";

const base = { origin: "https://help.acme.com", themeColor: "#6366f1" };
const iconUrl = "https://api.acme.com/branding/icon?host=help.acme.com";

describe("brandWebManifest", () => {
  it("leaves Open Helpdesk's own address to the static manifest", () => {
    expect(brandWebManifest({ ...base, title: "Open Helpdesk", shortTitle: "Open", icon: null })).toBeNull();
  });

  it("installs a brand with its name and icon, at absolute addresses", () => {
    const manifest = brandWebManifest({ ...base, title: "Acme Support", shortTitle: "Acme", icon: { url: iconUrl, type: "image/png", width: 512, height: 512 } });
    expect(manifest).toMatchObject({
      name: "Acme Support",
      short_name: "Acme Support",
      start_url: "https://help.acme.com/",
      scope: "https://help.acme.com/",
      icons: [{ src: iconUrl, sizes: "512x512", type: "image/png" }],
    });
  });

  it("declares an SVG icon as any size, and an image at the size it was drawn", () => {
    const icon = (type: string | null, width = 0, height = 0) =>
      brandWebManifest({ ...base, title: "Acme", shortTitle: "Acme", icon: { url: iconUrl, type, width, height } })?.icons;
    expect(icon("image/svg+xml")).toEqual([{ src: iconUrl, sizes: "any", type: "image/svg+xml" }]);
    expect(icon("image/webp", 96, 64)).toEqual([{ src: iconUrl, sizes: "96x64", type: "image/webp" }]);
    expect(icon(null, 200, 200)).toEqual([{ src: iconUrl, sizes: "200x200" }]);
  });

  it("keeps Open Helpdesk's icons for a brand that only changed the name, and shortens a long one", () => {
    const manifest = brandWebManifest({ ...base, title: "Acme Customer Care", shortTitle: "Acme", icon: null });
    expect(manifest?.short_name).toBe("Acme");
    expect(manifest?.icons.map((i) => i.src)).toEqual(["https://help.acme.com/icon-192.png", "https://help.acme.com/icon-512.png"]);
  });
});

describe("iconTypeOf", () => {
  it("reads the stored file's extension, not the signed link's query", () => {
    expect(iconTypeOf("https://s3.example/system/branding/icon.SVG?X-Amz-Signature=a.png")).toBe("image/svg+xml");
    expect(iconTypeOf("https://api.example/storage/files/workspaces/w/icon.jpeg?expires=1")).toBe("image/jpeg");
    expect(iconTypeOf("https://api.example/icon")).toBeNull();
  });
});

describe("brandIconUrl", () => {
  it("joins the API address, absolute or on the page's own origin", () => {
    expect(brandIconUrl("https://api.acme.com", "https://help.acme.com/x", "help.acme.com")).toBe(iconUrl);
    expect(brandIconUrl("https://dev.example.org/api/", "https://dev.example.org/", "dev.example.org")).toBe("https://dev.example.org/api/branding/icon?host=dev.example.org");
    expect(brandIconUrl("/api", "https://dev.example.org/login", "dev.example.org")).toBe("https://dev.example.org/api/branding/icon?host=dev.example.org");
  });
});
