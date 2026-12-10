import { describe, expect, it } from "vitest";
import { buildOf, compareVersions, isPreRelease, releaseOf, summarizeInstall, withoutBuild } from "./version";

describe("compareVersions", () => {
  const sorted = ["1.42.0", "1.43.0-dev.1+aaaaaaa", "1.43.0-dev.9+bbbbbbb", "1.43.0-dev.48+5116502", "1.43.0", "1.43.1", "1.44.0-dev.2+ccccccc", "2.0.0"];

  it("orders releases and the development work between them as semver does", () => {
    expect([...sorted].reverse().sort(compareVersions)).toEqual(sorted);
  });

  it("puts development work after the release it follows and before the one it leads to", () => {
    expect(compareVersions("1.43.0-dev.48+5116502", "1.42.0")).toBe(1);
    expect(compareVersions("1.43.0-dev.48+5116502", "1.43.0")).toBe(-1);
  });

  it("ignores build metadata and a leading v", () => {
    expect(compareVersions("1.43.0-dev.5+aaaaaaa", "1.43.0-dev.5+bbbbbbb")).toBe(0);
    expect(compareVersions("v1.39.0", "1.39.0")).toBe(0);
  });
});

describe("isPreRelease", () => {
  it("tells development work from releases", () => {
    expect(isPreRelease("1.43.0-dev.48+5116502")).toBe(true);
    expect(isPreRelease("1.43.0")).toBe(false);
  });
});

describe("withoutBuild", () => {
  it("drops the commit, keeping the version people read", () => {
    expect(withoutBuild("1.43.0-dev.48+5116502")).toBe("1.43.0-dev.48");
    expect(withoutBuild("1.43.0")).toBe("1.43.0");
  });
});

describe("buildOf and releaseOf", () => {
  it("split a development version into the release it leads to and its commit", () => {
    expect(buildOf("1.43.0-dev.48+5116502")).toBe("5116502");
    expect(releaseOf("1.43.0-dev.48+5116502")).toBe("1.43.0");
  });

  it("leave a release as it is", () => {
    expect(buildOf("1.43.0")).toBeNull();
    expect(releaseOf("1.43.0")).toBe("1.43.0");
  });
});

describe("summarizeInstall", () => {
  it("names development work after the release it leads to, not a component's commit count", () => {
    expect(summarizeInstall("1.43.0-dev.50+b98d006", "1.43.0-dev.51+3a81352", null, "1.42.0"))
      .toEqual({ state: "experimental", version: "1.43.0", latest: "1.42.0" });
  });

  it("is experimental when only one component carries development work", () => {
    expect(summarizeInstall("1.43.0", "1.44.0-dev.2+ccccccc", "1.43.0", "1.43.0").state).toBe("experimental");
  });

  it("says a release came out after the development work an install runs", () => {
    expect(summarizeInstall("1.43.0-dev.50+b98d006", "1.43.0-dev.51+3a81352", null, "1.43.0"))
      .toEqual({ state: "behind", version: "1.43.0", latest: "1.43.0" });
  });

  it("is up to date on the latest release, with one number for everything", () => {
    expect(summarizeInstall("1.43.0", "1.43.0", "1.43.0", "1.43.0"))
      .toEqual({ state: "up-to-date", version: "1.43.0", latest: "1.43.0" });
  });

  it("shows the product of a release whose components had numbers of their own", () => {
    expect(summarizeInstall("1.39.0", "1.39.0", "1.42.0", "1.42.0"))
      .toEqual({ state: "up-to-date", version: "1.42.0", latest: "1.42.0" });
  });

  it("goes by the oldest component to tell a newer release is out", () => {
    expect(summarizeInstall("1.43.0", "1.42.0", null, "1.43.0"))
      .toEqual({ state: "behind", version: "1.42.0", latest: "1.43.0" });
    expect(summarizeInstall("1.39.0", "1.39.0", "1.42.0", "1.43.0"))
      .toEqual({ state: "behind", version: "1.42.0", latest: "1.43.0" });
  });

  it("is up to date without knowing the latest release", () => {
    expect(summarizeInstall("1.43.0", "1.43.0", null, null).state).toBe("up-to-date");
  });

  it("tells when the components match no release", () => {
    expect(summarizeInstall("1.43.0", "1.43.1", null, "1.43.0"))
      .toEqual({ state: "unmatched", version: "1.43.1", latest: "1.43.0" });
  });
});
