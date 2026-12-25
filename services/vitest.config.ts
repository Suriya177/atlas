import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Tests run against the sources, so no build is needed first.
    alias: { "@atlas/shared": fileURLToPath(new URL("./shared/src/index.ts", import.meta.url)) },
  },
  test: { include: ["*/test/**/*.test.ts"] },
});
