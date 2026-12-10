const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Orders versions as semver does: a pre-release such as development work (1.43.0-dev.48+5116502)
 * comes before the release it leads to (1.43.0), build metadata (+5116502) does not count, and
 * pre-release parts compare as numbers when both are numeric (dev.9 before dev.48).
 */
export function compareVersions(a: string, b: string): number {
  const ma = a.trim().match(VERSION);
  const mb = b.trim().match(VERSION);
  if (!ma || !mb) return 0;
  for (let i = 1; i <= 3; i++) {
    const diff = Number(ma[i]) - Number(mb[i]);
    if (diff !== 0) return Math.sign(diff);
  }
  return comparePreRelease(ma[4], mb[4]);
}

function comparePreRelease(a: string | undefined, b: string | undefined): number {
  if (a === undefined || b === undefined) return a === b ? 0 : a === undefined ? 1 : -1;
  const pa = a.split(".");
  const pb = b.split(".");
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    const na = /^\d+$/.test(pa[i]) ? Number(pa[i]) : null;
    const nb = /^\d+$/.test(pb[i]) ? Number(pb[i]) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return Math.sign(na - nb);
    } else if (na !== null || nb !== null) {
      return na !== null ? -1 : 1;
    } else if (pa[i] !== pb[i]) {
      return pa[i] < pb[i] ? -1 : 1;
    }
  }
  return 0;
}

/** Whether a version is development work (or any pre-release) rather than a release. */
export function isPreRelease(version: string): boolean {
  return VERSION.exec(version.trim())?.[4] !== undefined;
}

/** The version without its build metadata: 1.43.0-dev.48+5116502 → 1.43.0-dev.48. */
export function withoutBuild(version: string): string {
  return version.replace(/\+.*$/, "");
}

/** The build metadata of a version, the commit it was built from: 1.43.0-dev.48+5116502 → 5116502. */
export function buildOf(version: string): string | null {
  const i = version.indexOf("+");
  return i < 0 ? null : version.slice(i + 1);
}

/** The release a version is or leads to: 1.43.0-dev.48+5116502 → 1.43.0. */
export function releaseOf(version: string): string {
  return version.replace(/[-+].*$/, "");
}

export type InstallState = "up-to-date" | "behind" | "experimental" | "unmatched";

export interface InstallSummary {
  state: InstallState;
  /** The one number shown for the whole install: a release, or the release its development work leads to. */
  version: string;
  /** The newest release, if known. */
  latest: string | null;
}

/**
 * One line for the whole install out of its components' versions. Development work on either
 * makes it experimental, named after the release it leads to; its components count their commits
 * apart (1.43.0-dev.50 and dev.51), so their own numbers belong in the details. An install is only
 * as new as its oldest component, so that one decides whether a newer release is out.
 */
export function summarizeInstall(
  backend: string,
  client: string,
  currentProduct: string | null,
  latest: string | null,
): InstallSummary {
  const oldest = compareVersions(backend, client) <= 0 ? backend : client;
  const newest = oldest === backend ? client : backend;
  const behind = latest !== null && compareVersions(currentProduct ?? oldest, latest) < 0;

  if (isPreRelease(backend) || isPreRelease(client)) {
    return { state: behind ? "behind" : "experimental", version: releaseOf(newest), latest };
  }
  if (behind) return { state: "behind", version: currentProduct ?? oldest, latest };
  // Releases before 1.43.0 gave the components numbers of their own: the product is looked up
  if (currentProduct) return { state: "up-to-date", version: currentProduct, latest };
  return { state: backend === client ? "up-to-date" : "unmatched", version: newest, latest };
}
