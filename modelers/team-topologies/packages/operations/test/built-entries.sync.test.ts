/**
 * The built files of the three entries, loaded as a host loads them: this package and the packages of
 * the suite it stands on, each built with its own tsup config into a folder without a node_modules
 * above it. A Node process of its own resolves and links them, not Vitest, whose aliases lead to the
 * sources. In the bare folder an import of zod, nanoid, jsonc-parser or the contract finds nothing.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { findPackageJSON } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as findings from "../src/findings.js";
import * as root from "../src/index.js";
import * as reading from "../src/reading.js";

const SUITE = fileURLToPath(new URL("../../../../../", import.meta.url));
const TSUP = join(SUITE, "node_modules/tsup/dist/cli-default.js");
const NAME = "@miragon/team-topologies-operations";
const OPERATIONS = "modelers/team-topologies/packages/operations";
const SCHEMA_MODEL = "modelers/team-topologies/packages/schema-model";

/** what the ./reading entry stands on, by npm name */
const LIGHT = {
  [NAME]: OPERATIONS,
  "@miragon/modeler-operations": "packages/operations",
  "@miragon/team-topologies-schema-model": SCHEMA_MODEL,
};
const CONTRACT = { "@miragon/modeler-api": "packages/api" };

const SOURCES = { ".": root, "./findings": findings, "./reading": reading };
type Entry = keyof typeof SOURCES;

const run = (args: readonly string[], cwd: string) =>
  spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: 60_000 });

/** builds packages of the suite into a folder's node_modules, as npm would unpack them */
const install = (folder: string, packages: Readonly<Record<string, string>>): void => {
  for (const [name, path] of Object.entries(packages)) {
    const to = join(folder, "node_modules", name);
    mkdirSync(to, { recursive: true });
    copyFileSync(join(SUITE, path, "package.json"), join(to, "package.json"));
    const build = run([TSUP, "--out-dir", join(to, "dist")], join(SUITE, path));
    expect(build.status, build.stderr).toBe(0);
  }
};

/** links a library of npm into a folder, the one the package of the suite at `from` resolves */
const link = (folder: string, name: string, from: string): void => {
  const manifest = findPackageJSON(name, pathToFileURL(join(SUITE, from, "package.json")));
  expect(manifest, name).toBeDefined();
  // a junction needs no privilege on Windows, and elsewhere the type is not read
  symlinkSync(dirname(manifest!), join(folder, "node_modules", name), "junction");
};

const LOAD = (entry: Entry): string => `
  import { registerHooks } from "node:module";
  const loaded = [];
  registerHooks({
    load(url, context, nextLoad) {
      loaded.push(url);
      return nextLoad(url, context);
    },
  });
  const entry = await import("${entry.replace(".", NAME)}");
  console.log(JSON.stringify({ exports: Object.keys(entry).sort(), loaded }));`;

const load = (folder: string, entry: Entry) =>
  run(["--input-type=module", "--eval", LOAD(entry)], folder);

/** the files of the suite whose code a process loaded, read off the source maps of the built ones */
const loadedSources = (stdout: string): string[] => {
  const { loaded } = JSON.parse(stdout) as { loaded: string[] };
  const sources = loaded
    .filter((url) => url.includes("/@miragon/"))
    .flatMap((url) => {
      const map = JSON.parse(readFileSync(`${fileURLToPath(url)}.map`, "utf8")) as {
        sources: string[];
      };
      return map.sources.map((source) => source.replaceAll("\\", "/"));
    });
  return [...new Set(sources)].map((source) => source.replace(/^.*?(?=(modelers|packages)\/)/, ""));
};

describe("the built entries", () => {
  let bare: string;
  let complete: string;

  beforeAll(() => {
    bare = mkdtempSync(join(tmpdir(), "team-topologies-operations-bare-"));
    install(bare, LIGHT);
    link(bare, "path-intersection", "packages/operations");
    complete = mkdtempSync(join(tmpdir(), "team-topologies-operations-"));
    cpSync(join(bare, "node_modules/@miragon"), join(complete, "node_modules/@miragon"), {
      recursive: true,
    });
    install(complete, CONTRACT);
    link(complete, "path-intersection", "packages/operations");
    for (const name of ["jsonc-parser", "nanoid", "zod"]) link(complete, name, SCHEMA_MODEL);
  }, 180_000);

  afterAll(() => {
    for (const folder of [bare, complete]) {
      if (folder) rmSync(folder, { recursive: true, force: true });
    }
  });

  it.each(Object.keys(SOURCES) as Entry[])("%s exports what its source does", (entry) => {
    const consumer = load(complete, entry);
    expect(consumer.status, consumer.stderr).toBe(0);
    expect((JSON.parse(consumer.stdout) as { exports: string[] }).exports).toEqual(
      Object.keys(SOURCES[entry]).sort(),
    );
  });

  it(". holds the engine and what the two light entries hold", () => {
    expect(Object.keys(SOURCES["."]).sort()).toEqual(
      [
        "teamTopologyEngine",
        ...Object.keys(SOURCES["./findings"]),
        ...Object.keys(SOURCES["./reading"]),
      ].sort(),
    );
  });

  it("./reading loads where neither zod nor nanoid is installed: of the schema model it takes ./interactions alone", () => {
    const consumer = load(bare, "./reading");
    expect(consumer.status, consumer.stderr).toBe(0);
    const sources = loadedSources(consumer.stdout);
    expect(sources.filter((source) => source.startsWith(`${OPERATIONS}/`)).sort()).toEqual(
      ["derive", "extract", "outline"].map((name) => `${OPERATIONS}/src/reading/${name}.ts`),
    );
    expect(sources.filter((source) => source.startsWith(`${SCHEMA_MODEL}/`)).sort()).toEqual(
      ["canvas-teams", "interactions", "lane-stacks", "types"].map(
        (name) => `${SCHEMA_MODEL}/src/${name}.ts`,
      ),
    );
  });

  it.each([".", "./findings"] as const)("%s is no light one: it fails there", (entry) => {
    const consumer = load(bare, entry);
    expect(consumer.status).not.toBe(0);
    expect(consumer.stderr).toMatch(
      /Cannot find package '(zod|nanoid|jsonc-parser|@miragon\/modeler-api)'/,
    );
  });

  it("./findings loads no file of the engine, and the root entry does", () => {
    const engineOf = (entry: Entry): string[] =>
      loadedSources(load(complete, entry).stdout).filter((source) =>
        source.startsWith(`${OPERATIONS}/src/engine/`),
      );
    expect(engineOf("./findings")).toEqual([]);
    expect(engineOf(".")).toContain(`${OPERATIONS}/src/engine/engine.ts`);
  });
});
