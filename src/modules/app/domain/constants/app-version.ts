// The core client's own build injects the version worked out from git (a release, or development
// work after one: scripts/build-version.cjs). Any other build that compiles this source (a product
// built on top of it) has no such value and reports the core client's manifest version.
import { version } from "../../../../../package.json";

declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : version;
