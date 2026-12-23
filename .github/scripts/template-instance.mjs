// Creates a modeler from the new-modeler template the way a person starts one (the skill's "After
// copying"), but on the shared packages of this checkout instead of the registry's, so a pull
// request, a release pull request included, tests the versions it is about to publish.
//   node .github/scripts/template-instance.mjs <target directory, new or empty>
// Needs the shared packages built (npm run build:shared). The install is not locked, as a new
// modeler's first one is not, and the Playwright browsers come from the caller (CI's job runs in
// the Playwright image; elsewhere: npx playwright install chromium).
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const newModelerScript = join(
  repositoryRoot,
  "plugins/modeler-kit/skills/new-modeler/scripts/new-modeler.mjs",
);

// The template ships no design-system files (the skill has them copied from the brand plugin); the
// renderers hold the same vendored copies, which stand in for them here.
const vendoredThemeSource = join(
  repositoryRoot,
  "modelers/event-storming/packages/renderer/src/theme",
);
const vendoredThemeFiles = ["cd-tokens.generated.css", "cd-tokens.generated.json", "cd-canvas.css"];

const sharedPackages = [
  { name: "@miragon/modeler-api", directory: "packages/api" },
  { name: "@miragon/modeler-shell", directory: "packages/shell" },
  { name: "@miragon/modeler-diagram-js", directory: "packages/diagram-js" },
];

/**
 * The shared packages of this checkout, packed as npm would publish them.
 */
class SharedPacks {
  #packs;

  constructor(destination) {
    for (const { name, directory } of sharedPackages) {
      if (!existsSync(join(repositoryRoot, directory, "dist"))) {
        throw new Error(`${name} is not built: run npm run build:shared first`);
      }
    }
    mkdirSync(destination, { recursive: true });
    const output = execFileSync(
      "npm",
      [
        "pack",
        "--json",
        "--ignore-scripts",
        `--pack-destination=${destination}`,
        ...sharedPackages.flatMap(({ name }) => ["-w", name]),
      ],
      { cwd: repositoryRoot, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
    );
    // An array in npm 10, an object keyed by workspace name in npm 12.
    this.#packs = Object.values(JSON.parse(output)).map(({ name, version, filename }) => ({
      name,
      version,
      archive: join(destination, filename),
    }));
  }

  /** Points the manifest's dependencies on shared packages at the packs and counts them. */
  replaceIn(manifest) {
    let replaced = 0;
    for (const section of ["dependencies", "devDependencies"]) {
      for (const { name, archive } of this.#packs) {
        if (manifest[section]?.[name] === undefined) continue;
        manifest[section][name] = archive;
        replaced++;
      }
    }
    return replaced;
  }

  // A pin that no longer matches the pack would let npm fetch the registry's copy, and the job would
  // pass without having tested the branch.
  assertInstalledIn(lockfile) {
    for (const { name, version } of this.#packs) {
      const installed = Object.entries(lockfile.packages).filter(([path]) =>
        path.endsWith(`node_modules/${name}`),
      );
      if (installed.length === 0) throw new Error(`${name} is not installed`);
      for (const [path, entry] of installed) {
        if (entry.version !== version || entry.resolved?.startsWith("http")) {
          throw new Error(
            `${path} is ${entry.version} from ${entry.resolved}, not the packed ${version}`,
          );
        }
      }
    }
  }

  toString() {
    return this.#packs.map(({ name, version }) => `${name}@${version}`).join(" and ");
  }
}

/**
 * A modeler made from the template in a folder of its own, installed on the packed shared packages.
 */
class TemplateInstance {
  #target;
  #packs;

  constructor(target) {
    this.#target = target;
    this.#packs = new SharedPacks(`${target}-packs`);
  }

  create() {
    this.#copyTemplate();
    this.#copyTheme();
    this.#useThePacks();
    this.#install();
    // The placeholders changed line lengths.
    this.#run("npm", ["run", "format", "--", "--log-level=warn"]);
  }

  toString() {
    return `A modeler from the template is ready in ${this.#target}, on ${this.#packs} of this checkout.`;
  }

  #copyTemplate() {
    const placeholders = {
      "--notation": "capability-map",
      "--name": "Capability Map",
      "--ext": "capmap",
      "--repo": "capability-map-modeler",
    };
    execFileSync(
      process.execPath,
      [newModelerScript, this.#target, ...Object.entries(placeholders).flat()],
      { stdio: "inherit" },
    );
  }

  #copyTheme() {
    const themeTarget = join(this.#target, "packages/renderer/src/theme");
    for (const file of vendoredThemeFiles) {
      copyFileSync(join(vendoredThemeSource, file), join(themeTarget, file));
    }
  }

  #useThePacks() {
    let replaced = 0;
    for (const path of this.#manifestsUnder(this.#target)) {
      const manifest = JSON.parse(readFileSync(path, "utf8"));
      replaced += this.#packs.replaceIn(manifest);
      writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
    }
    if (replaced === 0) throw new Error("No manifest of the template depends on a shared package");
  }

  #install() {
    // Husky's prepare script would point this throwaway repository's hooks at the template's.
    this.#run("git", ["init", "--quiet"]);
    this.#run("npm", ["install", "--no-audit", "--no-fund"], { HUSKY: "0" });
    this.#packs.assertInstalledIn(
      JSON.parse(readFileSync(join(this.#target, "package-lock.json"), "utf8")),
    );
  }

  #manifestsUnder(directory) {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return entry.name === "node_modules" ? [] : this.#manifestsUnder(path);
      }
      return entry.name === "package.json" ? [path] : [];
    });
  }

  #run(command, args, environment = {}) {
    execFileSync(command, args, {
      stdio: "inherit",
      cwd: this.#target,
      env: { ...process.env, ...environment },
    });
  }
}

if (!process.argv[2]) {
  console.error("usage: node .github/scripts/template-instance.mjs <target directory>");
  process.exit(2);
}

const instance = new TemplateInstance(resolve(process.argv[2]));
instance.create();
console.log(instance.toString());
