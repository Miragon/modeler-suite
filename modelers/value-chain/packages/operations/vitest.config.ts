import { fileURLToPath } from "node:url";
import { defineProject } from "vitest/config";

const sourceFile = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/**
 * The project `operations` of the modeler's vitest.config.ts, and `npm run test -w
 * @miragon/value-chain-operations` alone, on Windows too (CI job operations-windows) with nothing
 * built: the kit and the schema model come from source, where the modeler's `unit` project takes
 * them from their dist.
 */
export default defineProject({
  resolve: {
    alias: {
      "@miragon/value-chain-schema-model": sourceFile("../schema-model/src/index.ts"),
      "@miragon/modeler-operations/conformance": sourceFile(
        "../../../../packages/operations/src/conformance.ts",
      ),
      "@miragon/modeler-operations": sourceFile("../../../../packages/operations/src/index.ts"),
    },
  },
  test: {
    name: "operations",
    environment: "node",
    include: ["test/**/*.test.ts"],
    // as the kit's own: a timed check near the size cap takes up to three runs
    testTimeout: 300_000,
  },
});
