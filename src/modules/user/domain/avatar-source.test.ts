import { describe, expect, it } from "vitest";
import { avatarSource } from "./avatar-source";
import { AVATAR_STYLES, effectiveAvatarStyle, isAvatarStyle } from "./avatar-style";

describe("avatarSource", () => {
  it("shows the photo whatever the style", () => {
    for (const style of AVATAR_STYLES) {
      expect(avatarSource({ avatarUrl: "/a.png", userId: "01J", firstName: "Ana" }, style)).toEqual({ kind: "photo", url: "/a.png" });
    }
  });

  it("draws the blob from the id, not the name, by default", () => {
    expect(avatarSource({ userId: "01J", firstName: "Ana", lastName: "López" })).toEqual({ kind: "blob", seed: "01J", design: "blobs" });
    expect(avatarSource({ avatarUrl: null, userId: "01J", firstName: "Other" })).toEqual({ kind: "blob", seed: "01J", design: "blobs" });
  });

  it("draws the blobs when chosen", () => {
    expect(avatarSource({ userId: "01J" }, "blobs")).toEqual({ kind: "blob", seed: "01J", design: "blobs" });
  });

  it("keeps the initials without an id", () => {
    expect(avatarSource({ firstName: "ana", lastName: "lópez" })).toEqual({ kind: "initials", initials: "AL" });
    expect(avatarSource({ userId: null, firstName: "Ana" }, "blobs")).toEqual({ kind: "initials", initials: "A" });
  });

  it("shows the initials in the initials style, even with an id", () => {
    expect(avatarSource({ userId: "01J", firstName: "Ana", lastName: "López" }, "initials")).toEqual({ kind: "initials", initials: "AL" });
  });

  it("shows the grey figure in the grey style, even with a name", () => {
    expect(avatarSource({ userId: "01J", firstName: "Ana", lastName: "López" }, "gray")).toEqual({ kind: "figure" });
  });

  it("shows the figure with neither id nor name", () => {
    expect(avatarSource({})).toEqual({ kind: "figure" });
    expect(avatarSource({ userId: "01J", firstName: "  ", lastName: "" }, "initials")).toEqual({ kind: "figure" });
  });
});

describe("effectiveAvatarStyle", () => {
  it("takes the workspace's own choice first", () => {
    expect(effectiveAvatarStyle("initials", "gray")).toBe("initials");
  });

  it("falls back to the installation, then to the blobs", () => {
    expect(effectiveAvatarStyle(null, "initials")).toBe("initials");
    expect(effectiveAvatarStyle(undefined, undefined)).toBe("blobs");
  });

  it("ignores a style it does not know", () => {
    expect(effectiveAvatarStyle("unicorns", "gray")).toBe("gray");
    expect(effectiveAvatarStyle(null, "unicorns")).toBe("blobs");
    expect(isAvatarStyle("Blobs")).toBe(false);
    expect(isAvatarStyle("robots")).toBe(false);
  });
});
