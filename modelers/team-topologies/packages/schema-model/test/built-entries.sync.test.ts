// @vitest-environment node
/**
 * The built files of the light entry, loaded as a host does that installs nothing for it: built with
 * the package's own tsup config into a folder without a node_modules above it, where an import of zod
 * or nanoid finds nothing. A Node process of its own resolves and links them, not Vitest.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as interactions from "@miragon/team-topologies-schema-model/interactions";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const TSUP = join(PACKAGE, "../../../../node_modules/tsup/dist/cli-default.js");
const NAME = "@miragon/team-topologies-schema-model";

const DOCUMENT = {
  nodes: [
    { id: "app", position: { x: 0, y: 0 }, size: { width: 300, height: 100 } },
    { id: "platform", position: { x: 0, y: 200 }, size: { width: 300, height: 100 } },
  ],
  interactions: [
    {
      id: "service",
      mode: "x-as-a-service",
      position: { x: 100, y: 90 },
      size: { width: 40, height: 120 },
    },
  ],
};

/** How a consumer of each module system gets an entry as `entry`. */
const LOADERS = {
  import: (name: string) => `const entry = await import("${name}");`,
  require: (name: string) =>
    `const { createRequire } = await import("node:module");
     const entry = createRequire(process.cwd() + "/")("${name}");`,
};
type Loader = keyof typeof LOADERS;

const run = (args: readonly string[], cwd: string) =>
  spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: 60_000 });

describe("the built ./interactions entry", () => {
  let installed: string;

  const consume = (loader: Loader, name: string, code: string) =>
    run(["--input-type=module", "--eval", `${LOADERS[loader](name)}\n${code}`], installed);

  beforeAll(() => {
    installed = mkdtempSync(join(tmpdir(), "team-topologies-schema-model-"));
    copyFileSync(join(PACKAGE, "package.json"), join(installed, "package.json"));
    const build = run([TSUP, "--out-dir", join(installed, "dist")], PACKAGE);
    expect(build.status, build.stderr).toBe(0);
  }, 90_000);

  afterAll(() => rmSync(installed, { recursive: true, force: true }));

  it.each(["import", "require"] as const)(
    "loads by %s where neither zod nor nanoid is installed, and exports what its source does",
    (loader) => {
      const consumer = consume(
        loader,
        `${NAME}/interactions`,
        `const ends = entry.interactionEnds(${JSON.stringify(DOCUMENT)});
         console.log(JSON.stringify({ exports: Object.keys(entry).sort(), ends }));`,
      );
      expect(consumer.status, consumer.stderr).toBe(0);
      expect(JSON.parse(consumer.stdout)).toEqual({
        exports: Object.keys(interactions).sort(),
        ends: interactions.interactionEnds(DOCUMENT),
      });
    },
  );

  it.each(["import", "require"] as const)(
    "is the only light one: the root entry fails there by %s",
    (loader) => {
      const consumer = consume(loader, NAME, "");
      expect(consumer.status).not.toBe(0);
      expect(consumer.stderr).toMatch(
        /Cannot find (module|package) '(zod|nanoid|jsonc-parser|@miragon\/modeler-api)'/,
      );
    },
  );
});
