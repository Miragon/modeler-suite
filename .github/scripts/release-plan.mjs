// Lists what a release publishes, as job matrices in $GITHUB_OUTPUT.
//   node .github/scripts/release-plan.mjs '<paths_released of release-please-action>'
//   node .github/scripts/release-plan.mjs --all                         (the dry run)
//   node .github/scripts/release-plan.mjs --webapp-tag <release tag>    (deploys one web app again)
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { notationApps } from "../../extensions/confluence/notation-apps.mjs";

// Modelers on main that are not public yet: a release tags them and publishes nothing of them.
// Taking one off is the decision to publish it (docs/ci-and-releases.md, "A modeler that is held back").
const HELD_BACK = new Set(["domain-storytelling"]);

class Suite {
  #root;

  constructor(root) {
    this.#root = root;
    this.components = this.readJson("release-please-config.json").packages;
    this.workspaces = Object.keys(this.readJson("package-lock.json").packages).filter(
      (path) => path !== "" && !path.includes("node_modules/"),
    );
  }

  has(path) {
    return existsSync(join(this.#root, path));
  }

  readJson(path) {
    return JSON.parse(readFileSync(join(this.#root, path), "utf8"));
  }

  componentsTagged(tag) {
    const name = /^(.+)-v\d+\.\d+\.\d+$/.exec(tag)?.[1];
    return Object.keys(this.components).filter(
      (path) => name && this.components[path].component === name,
    );
  }

  tagOf(component, name, version) {
    return `${this.components[component]?.component ?? name}-v${version}`;
  }
}

class Release {
  constructor(suite, [argument = "", tag = ""], eventPath) {
    this.webappTag = argument === "--webapp-tag" ? tag : undefined;
    this.components = this.#componentsOf(suite, argument);
    this.dryRun = argument === "--all" && this.#allowsDryRun(eventPath);
  }

  get redeploysWebapp() {
    return this.webappTag !== undefined;
  }

  componentOf(directory) {
    return this.components.find((path) => directory === path || directory.startsWith(`${path}/`));
  }

  holdsBack(modeler) {
    return HELD_BACK.has(modeler) && !this.dryRun;
  }

  #componentsOf(suite, argument) {
    if (this.redeploysWebapp) return suite.componentsTagged(this.webappTag);
    return argument === "--all" ? Object.keys(suite.components) : JSON.parse(argument || "[]");
  }

  // The workflow also passes --all when a release names no path, so there the dry_run input decides.
  #allowsDryRun(eventPath) {
    if (!eventPath) return true;
    const event = JSON.parse(readFileSync(eventPath, "utf8"));
    return String(event.inputs?.dry_run) === "true";
  }
}

class ConfluenceApp {
  #modelers;

  constructor(apps) {
    this.#modelers = new Set(apps.map((app) => app.replace(/-confluence$/, "")));
  }

  isDeployedBy(release) {
    return (
      !release.redeploysWebapp &&
      release.components.some((component) => this.#bundles(component, release))
    );
  }

  // An operations package, the kit (packages/operations) or a modeler's, is for a host without a
  // canvas: no app bundles it.
  #bundles(component, release) {
    if (component.endsWith("packages/operations")) return false;
    if (component === "extensions/confluence" || component.startsWith("packages/")) return true;
    const [, modeler, ...rest] = component.split("/");
    if (!component.startsWith("modelers/") || !this.#modelers.has(modeler)) return false;
    if (release.holdsBack(modeler)) return false;
    const inside = rest.join("/");
    return (
      inside === "" ||
      inside.startsWith("packages/") ||
      inside === "apps/ide-editor" ||
      inside === "apps/confluence"
    );
  }
}

class ReleasePlan {
  #suite;
  #release;
  #npm = [];
  #vscode = [];
  #orca = [];
  #webapp = [];
  #held = new Set();
  #forge;

  constructor(suite, release, confluenceApp) {
    this.#suite = suite;
    this.#release = release;
    this.#forge = confluenceApp.isDeployedBy(release);
    for (const directory of suite.workspaces) this.#add(directory);
  }

  get isComplete() {
    return !this.#release.redeploysWebapp || this.#webapp.length === 1;
  }

  toSummary() {
    const listed = (names) => names.join(", ") || "none";
    const lines = [
      `Released components: ${listed(this.#release.components)}`,
      `npm: ${listed(this.#npm.map(({ name }) => name))}`,
      `VS Code: ${listed(this.#vscode.map(({ name }) => name))}`,
      `Orca: ${listed(this.#orca.map(({ id }) => id))}`,
      `Web apps: ${listed(this.#webapp.map(({ tag }) => tag))}`,
      `Confluence (Forge): ${this.#forge ? "deploy" : "none"}`,
    ];
    if (this.#held.size) {
      lines.push(`Held back, released without a publish: ${listed([...this.#held])}`);
    }
    return lines.join("\n");
  }

  toOutput() {
    const matrices = {
      npm: this.#npm,
      vscode: this.#vscode,
      orca: this.#orca,
      webapp: this.#webapp,
      forge: this.#forge,
    };
    return Object.entries(matrices)
      .map(([name, value]) => `${name}=${JSON.stringify(value)}\n`)
      .join("");
  }

  #add(directory) {
    const component = this.#release.componentOf(directory);
    if (!component) return;
    const modeler = directory.startsWith("modelers/") ? directory.split("/")[1] : "";
    if (this.#release.holdsBack(modeler)) {
      this.#held.add(modeler);
      return;
    }
    const workspace = {
      modeler,
      directory,
      component,
      manifest: this.#suite.readJson(`${directory}/package.json`),
    };
    this.#addWebapp(workspace);
    if (!this.#release.redeploysWebapp) this.#addPackage(workspace);
  }

  #addWebapp({ modeler, directory, component, manifest }) {
    if (directory !== `modelers/${modeler}/apps/webapp`) return;
    if (!this.#suite.has(`modelers/${modeler}/netlify.toml`)) return;
    this.#webapp.push({
      modeler,
      directory,
      siteIdVariable: `NETLIFY_SITE_ID_${modeler.toUpperCase().replaceAll("-", "_")}`,
      tag: this.#release.webappTag ?? this.#suite.tagOf(component, manifest.name, manifest.version),
    });
  }

  #addPackage({ modeler, directory, component, manifest }) {
    const { name } = manifest;
    if (this.#suite.has(`${directory}/orca-plugin.json`)) {
      const { id, version } = this.#suite.readJson(`${directory}/orca-plugin.json`);
      const tag = this.#suite.tagOf(component, name, version);
      this.#orca.push({ modeler, directory, name, id, version, tag });
    } else if (manifest.engines?.vscode) {
      this.#vscode.push({ modeler, directory, name, vsix: `${name}.vsix` });
    } else if (!manifest.private) {
      this.#npm.push({ modeler, directory, name });
    }
  }
}

const suite = new Suite(process.cwd());
const release = new Release(suite, process.argv.slice(2), process.env.GITHUB_EVENT_PATH);
const plan = new ReleasePlan(suite, release, new ConfluenceApp(notationApps));

if (!plan.isComplete) {
  console.error(
    `::error::${release.webappTag || "(empty)"} is no release tag of a web app that is deployed.`,
  );
  process.exit(1);
}

console.log(plan.toSummary());
const output = process.env.GITHUB_OUTPUT;
if (output) appendFileSync(output, plan.toOutput());
else process.stdout.write(plan.toOutput());
