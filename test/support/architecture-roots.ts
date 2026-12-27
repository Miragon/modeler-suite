import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Every root with its own lint and dependency-cruiser config. */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

export interface ArchitectureRoot {
  /** As the repository names it, such as `packages/shell` or `modelers/event-storming`. */
  readonly name: string;
  readonly path: string;
}

const SHARED_PACKAGES = [
  "packages/api",
  "packages/shell",
  "packages/diagram-js",
  "packages/operations",
  "packages/confluence",
];

export const ARCHITECTURE_ROOTS: readonly ArchitectureRoot[] = [
  ...SHARED_PACKAGES,
  ...readdirSync(join(ROOT, "modelers")).map((modeler) => `modelers/${modeler}`),
].map((name) => ({ name, path: join(ROOT, name) }));
