import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// The version this build carries: a release, or development work after one (scripts/build-version.cjs)
const { computeVersion } = createRequire(import.meta.url)("./scripts/build-version.cjs");
const appVersion: string = computeVersion(fileURLToPath(new URL(".", import.meta.url)));

export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  server: { port: 5173 },
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
});
