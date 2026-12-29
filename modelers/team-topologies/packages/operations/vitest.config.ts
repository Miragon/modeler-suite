import { fileURLToPath } from "node:url";
import { defineProject } from "vitest/config";

const sourceFile = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/**
 * The project `operations` of the modeler's vitest.config.ts, and `npm run test -w
 * @miragon/team-topologies-operations` alone, on Windows too (CI job operations-windows) with
 * nothing built: the kit, the schema model and the contract its ./notation entry stands on come from
 * source.
 */
export default defineProject({
  resolve: {
    alias: {
      "@miragon/team-topologies-schema-model/interactions": sourceFile(
        "../schema-model/src/interactions.ts",
      ),
      "@miragon/team-topologies-schema-model/notation": sourceFile(
        "../schema-model/src/notation/index.ts",
      ),
      "@miragon/team-topologies-schema-model": sourceFile("../schema-model/src/index.ts"),
      "@miragon/modeler-operations/conformance": sourceFile(
        "../../../../packages/operations/src/conformance.ts",
      ),
      "@miragon/modeler-operations": sourceFile("../../../../packages/operations/src/index.ts"),
      "@miragon/modeler-api": sourceFile("../../../../packages/api/src/index.ts"),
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
