/**
 * The shape of the release workflow: every target is built and checked without an environment,
 * then published from a job that needs every build, so all environments ask for approval at once
 * and one "Review deployments" approves them. npm's trusted publishing is bound to this file name
 * and to the environment `npm` of the job that runs `npm publish`.
 *
 * And what its plan lists: the publish jobs take their matrices from the plan script alone, so a
 * modeler the script holds back reaches no registry, marketplace, catalog or web app site.
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RELEASE = join(ROOT, ".github/workflows/release-please.yml");

interface Job {
  needs?: string | string[];
  if?: string;
  environment?: string;
  steps?: { uses?: string; if?: string; run?: string; env?: Record<string, string> }[];
}

const { jobs, concurrency } = parseYaml(readFileSync(RELEASE, "utf8")) as {
  jobs: Record<string, Job>;
  concurrency: { group: string };
};
const ids = Object.keys(jobs);
const buildJobs = ids.filter((id) => id.startsWith("build-"));
const publishJobs = ids.filter((id) => id.startsWith("publish-"));

describe("the release workflow", () => {
  it("is the file npm's trusted publishers name", () => {
    expect(existsSync(RELEASE)).toBe(true);
  });

  it("plans, builds and publishes, with nothing in between", () => {
    expect(ids).toEqual(["plan", ...buildJobs, ...publishJobs]);
    expect(buildJobs).toEqual([
      "build-npm",
      "build-vscode",
      "build-orca",
      "build-forge",
      "build-webapp",
    ]);
    expect(publishJobs).toEqual([
      "publish-npm",
      "publish-vscode",
      "publish-orca",
      "publish-forge",
      "publish-webapp",
    ]);
  });

  it("builds without an environment, so nothing waits for an approval before it is checked", () => {
    for (const id of buildJobs) {
      expect(jobs[id]?.environment, id).toBeUndefined();
      expect(jobs[id]?.needs, id).toBe("plan");
    }
  });

  it("publishes from jobs that each need every build, so their approvals come at once", () => {
    for (const id of publishJobs) {
      expect(jobs[id]?.environment, id).toBeDefined();
      expect(jobs[id]?.needs, id).toEqual(["plan", ...buildJobs]);
    }
  });

  it("runs npm publish in the environment npm only", () => {
    const publishing = ids.filter((id) =>
      jobs[id]?.steps?.some((step) => /\bnpm publish\b/.test(step.run ?? "")),
    );
    expect(publishing).toEqual(["publish-npm"]);
    expect(jobs["publish-npm"]?.environment).toBe("npm");
  });

  it("deploys a web app in the environment netlify only, and never in a dry run", () => {
    const deploying = ids.filter((id) =>
      jobs[id]?.steps?.some((step) => /deploy-webapp\.sh/.test(step.run ?? "")),
    );
    expect(deploying).toEqual(["publish-webapp"]);
    expect(jobs["publish-webapp"]?.environment).toBe("netlify");
    expect(jobs["publish-webapp"]?.if).toContain("!inputs.dry_run");
  });

  // GitHub keeps one waiting run per group and cancels the one it replaces.
  it("keeps a dry run and a redeploy out of the releases' queue", () => {
    expect(concurrency.group).toBe(
      "${{ (inputs.dry_run || inputs.redeploy_webapp) && format('release-{0}', github.run_id) || 'release' }}",
    );
  });

  it("releases nothing when it deploys a web app again", () => {
    const releasing = jobs["plan"]?.steps?.find((step) =>
      step.uses?.startsWith("googleapis/release-please-action@"),
    );
    expect(releasing?.if).toBe("${{ !inputs.dry_run && !inputs.redeploy_webapp }}");
  });

  it("deploys the Confluence app in the environment atlassian only, and only while PUBLISH_CONFLUENCE is 'true'", () => {
    const deploying = ids.filter((id) =>
      jobs[id]?.steps?.some((step) => /\bforge deploy\b/.test(step.run ?? "")),
    );
    expect(deploying).toEqual(["publish-forge"]);
    expect(jobs["publish-forge"]?.environment).toBe("atlassian");
    expect(jobs["publish-forge"]?.if).toContain("vars.PUBLISH_CONFLUENCE == 'true'");
    expect(jobs["publish-forge"]?.if).toContain("!inputs.dry_run");
  });

  it("builds the Confluence app only when it may be deployed or for a dry run, so it holds up no other release", () => {
    const condition = jobs["build-forge"]?.if ?? "";
    expect(condition).toContain("needs.plan.outputs.forge == 'true'");
    expect(condition).toContain("vars.PUBLISH_CONFLUENCE == 'true'");
    expect(condition).toContain("inputs.dry_run");
    expect(condition).toContain("inputs.approve_major_version");
  });

  it("approves a Forge major version only for the input approve_major_version", () => {
    const deploy = jobs["publish-forge"]?.steps?.find((step) =>
      /forge deploy/.test(step.run ?? ""),
    );
    expect(deploy?.env?.["APPROVE_MAJOR_VERSION"]).toBe("${{ inputs.approve_major_version }}");
    expect(deploy?.run).toMatch(/"\$APPROVE_MAJOR_VERSION" == "true".*MAJOR_VERSION_RULE/);
    expect(deploy?.run).toContain("--non-interactive");
  });
});

const PLAN = join(ROOT, ".github/scripts/release-plan.mjs");
const MATRICES = ["npm", "vscode", "orca"] as const;

interface Webapp {
  modeler: string;
  directory: string;
  siteIdVariable: string;
  tag: string;
}

type Plan = Record<(typeof MATRICES)[number], { modeler: string; name: string }[]> & {
  webapp: Webapp[];
};

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(join(ROOT, path), "utf8")) as T;
}

/**
 * The matrices the plan writes for a release of these paths, or for other arguments of the script,
 * in the suite at `root`: run by hand, or in a workflow run whose event is the file at `eventPath`.
 */
function plan(released: string | string[], root = ROOT, eventPath = ""): Plan {
  const printed = execFileSync(process.execPath, [PLAN, ...[released].flat()], {
    cwd: root,
    encoding: "utf8",
    // CI sets both for the step that runs this test: the plan would write its matrices into that
    // run's output and read that run's event.
    env: { ...process.env, GITHUB_OUTPUT: "", GITHUB_EVENT_PATH: eventPath },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const matrix = <Key extends keyof Plan>(key: Key): Plan[Key] => {
    const line = new RegExp(`^${key}=(.*)$`, "m").exec(printed)?.[1];
    if (line === undefined) throw new Error(`The plan printed no ${key} matrix:\n${printed}`);
    return JSON.parse(line) as Plan[typeof key];
  };
  return {
    npm: matrix("npm"),
    vscode: matrix("vscode"),
    orca: matrix("orca"),
    webapp: matrix("webapp"),
  };
}

/** Whether the plan deploys the Confluence app for a release of these paths. */
function deploysConfluence(argument: string): boolean {
  const printed = execFileSync(process.execPath, [PLAN, argument], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, GITHUB_OUTPUT: "", GITHUB_EVENT_PATH: "" },
  });
  return /^forge=true$/m.test(printed);
}

function names(planned: Plan): Record<(typeof MATRICES)[number], string[]> {
  const namesIn = (key: (typeof MATRICES)[number]): string[] =>
    planned[key].map(({ name }) => name);
  return { npm: namesIn("npm"), vscode: namesIn("vscode"), orca: namesIn("orca") };
}

function modelersIn(planned: Plan): string[] {
  const modelers = [...MATRICES, "webapp" as const].flatMap((key) =>
    planned[key].map(({ modeler }) => modeler),
  );
  return [...new Set(modelers)].filter((modeler) => modeler !== "").sort();
}

/**
 * A suite of its own in a temporary folder, as far as the plan reads one: per modeler a public
 * package, an extension, an Orca plugin and a deployed web app, each a component.
 */
function suiteOf(modelers: string[]): { root: string; components: string[] } {
  const root = mkdtempSync(join(tmpdir(), "release-plan-"));
  const write = (path: string, content: object): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(content));
  };
  const components = modelers.flatMap((modeler) => {
    const folder = `modelers/${modeler}`;
    write(`${folder}/packages/renderer/package.json`, { name: `@miragon/${modeler}-renderer` });
    write(`${folder}/apps/vscode/package.json`, {
      name: `${modeler}-modeler`,
      private: true,
      engines: { vscode: "^1.96.0" },
    });
    write(`${folder}/apps/orca/package.json`, { name: `${modeler}-orca`, private: true });
    write(`${folder}/apps/orca/orca-plugin.json`, { id: `${modeler}-modeler`, version: "0.1.0" });
    write(`${folder}/apps/webapp/package.json`, { name: `${modeler}-webapp`, private: true });
    writeFileSync(join(root, folder, "netlify.toml"), "");
    return ["packages/renderer", "apps/vscode", "apps/orca", "apps/webapp"].map(
      (workspace) => `${folder}/${workspace}`,
    );
  });
  const keyed = (paths: string[]): Record<string, object> =>
    Object.fromEntries(paths.map((path) => [path, {}]));
  write("release-please-config.json", { packages: keyed(components) });
  write("package-lock.json", { packages: keyed(["", ...components]) });
  return { root, components };
}

interface ExtensionManifest {
  name: string;
  publisher: string;
  extensionPack?: string[];
}

const everyComponent = Object.keys(
  readJson<{ packages: Record<string, object> }>("release-please-config.json").packages,
);

function componentsOf(modeler: string): string[] {
  const folder = `modelers/${modeler}`;
  return everyComponent.filter((path) => path === folder || path.startsWith(`${folder}/`));
}

function extensionOf(modeler: string): ExtensionManifest {
  return readJson<ExtensionManifest>(`modelers/${modeler}/apps/vscode/package.json`);
}

/**
 * The modelers `HELD_BACK` of the plan script names. The pull request that makes one public takes
 * it off both lists, and the cases that run once per held modeler go with it.
 */
const HELD_BACK: string[] = ["domain-storytelling"];

describe("the release plan", () => {
  it("publishes the extension of a modeler whose component released", () => {
    expect(names(plan('["modelers/c4/apps/vscode"]'))).toEqual({
      npm: [],
      vscode: ["c4-modeler"],
      orca: [],
    });
  });

  it.each([
    ["the Confluence app alone", "extensions/confluence", true],
    ["the Confluence package", "packages/confluence", true],
    ["the shell", "packages/shell", true],
    ["a notation's Confluence app", "modelers/wardley-maps/apps/confluence", true],
    ["a notation's IDE editor", "modelers/value-chain/apps/ide-editor", true],
    ["a notation's renderer", "modelers/event-storming/packages/renderer", true],
    ["Team Topologies in lockstep", "modelers/team-topologies", true],
    ["a notation's VS Code extension", "modelers/event-storming/apps/vscode", false],
    ["a modeler the app does not carry", "modelers/c4/packages/renderer", false],
    ["the operations kit", "packages/operations", false],
    ["a notation's operations package", "modelers/event-storming/packages/operations", false],
  ])("deploys the Confluence app for a release of %s: %s", (_, component, deploys) => {
    expect(deploysConfluence(JSON.stringify([component]))).toBe(deploys);
  });

  it("deploys the Confluence app in the dry run, which builds it", () => {
    expect(deploysConfluence("--all")).toBe(true);
  });

  it.each([
    [
      "a web app of its own component",
      "modelers/wardley-maps/apps/webapp",
      { modeler: "wardley-maps", siteIdVariable: "NETLIFY_SITE_ID_WARDLEY_MAPS" },
      "wardley-webapp-v",
    ],
    [
      "Team Topologies in lockstep",
      "modelers/team-topologies",
      { modeler: "team-topologies", siteIdVariable: "NETLIFY_SITE_ID_TEAM_TOPOLOGIES" },
      "team-topologies-v",
    ],
  ])("deploys the web app for a release of %s", (_, component, webapp, tagPrefix) => {
    const { version } = readJson<{ version: string }>(
      `modelers/${webapp.modeler}/apps/webapp/package.json`,
    );
    const directory = `modelers/${webapp.modeler}/apps/webapp`;
    expect(plan(JSON.stringify([component])).webapp).toEqual([
      { ...webapp, directory, tag: `${tagPrefix}${version}` },
    ]);
  });

  it.each([
    "modelers/wardley-maps/packages/renderer",
    "modelers/value-chain/apps/webapp",
    "modelers/board/apps/webapp",
  ])("deploys no web app for a release of %s", (component) => {
    expect(plan(JSON.stringify([component])).webapp).toEqual([]);
  });

  it("lists every web app with a netlify.toml for the dry run", () => {
    const deployed = readdirSync(join(ROOT, "modelers")).filter((modeler) =>
      existsSync(join(ROOT, `modelers/${modeler}/netlify.toml`)),
    );
    expect(deployed).toContain("c4");
    expect(
      plan("--all")
        .webapp.map(({ modeler }) => modeler)
        .sort(),
    ).toEqual(deployed.sort());
  });

  it.each([
    ["wardley-webapp-v0.17.0", "wardley-maps"],
    ["team-topologies-v0.25.0", "team-topologies"],
  ])("deploys the web app of the release tag %s again, and nothing else", (tag, modeler) => {
    const planned = plan(["--webapp-tag", tag]);
    expect(names(planned)).toEqual({ npm: [], vscode: [], orca: [] });
    expect(planned.webapp).toMatchObject([{ modeler, tag }]);
  });

  it.each([
    "",
    "main",
    "wardley-webapp",
    "unknown-v1.0.0",
    "c4-vscode-v0.3.0",
    "board-webapp-v0.5.0",
  ])("refuses '%s' as the release tag of a deployed web app", (tag) => {
    expect(() => plan(["--webapp-tag", tag])).toThrow(/is no release tag of a web app/);
  });

  it("holds back exactly the modelers this test names", () => {
    const listedForADryRun = modelersIn(plan("--all"));
    const listedForARelease = modelersIn(plan(JSON.stringify(everyComponent)));
    expect(listedForADryRun.filter((modeler) => !listedForARelease.includes(modeler))).toEqual(
      HELD_BACK,
    );
  });

  // A held modeler is on main before it is public: its components release, nothing of it leaves.
  it.each(HELD_BACK)("publishes nothing of %s, whichever of its components released", (modeler) => {
    const components = componentsOf(modeler);
    expect(components.length).toBeGreaterThan(0);
    expect(modelersIn(plan(JSON.stringify(components)))).toEqual([]);
    for (const component of components) {
      expect(modelersIn(plan(JSON.stringify([component]))), component).toEqual([]);
    }
  });

  it.each(HELD_BACK)("publishes the rest of a release %s is part of", (modeler) => {
    const released = JSON.stringify([...componentsOf(modeler), "modelers/c4/apps/vscode"]);
    expect(names(plan(released)).vscode).toEqual(["c4-modeler"]);
  });

  it.each(HELD_BACK)("lists %s for the dry run, which builds and smoke-tests it", (modeler) => {
    expect(names(plan("--all")).vscode).toContain(extensionOf(modeler).name);
  });

  // The workflow passes --all whenever the released paths come out empty, in a release as well.
  it.each(HELD_BACK)(
    "lifts the hold on %s inside a workflow run for the dry_run input alone",
    (modeler) => {
      const held = extensionOf(modeler).name;
      const folder = mkdtempSync(join(tmpdir(), "release-event-"));
      const extensionsListedFor = (event: object): string[] => {
        const eventPath = join(folder, "event.json");
        writeFileSync(eventPath, JSON.stringify(event));
        return names(plan("--all", ROOT, eventPath)).vscode;
      };
      try {
        expect(extensionsListedFor({ inputs: { dry_run: "true" } })).toContain(held);
        expect(extensionsListedFor({ inputs: { dry_run: true } })).toContain(held);
        const aPush = { ref: "refs/heads/main" };
        const startedByHandWithoutTheInput = { inputs: { dry_run: "false" } };
        for (const release of [aPush, startedByHandWithoutTheInput, { inputs: null }]) {
          const listed = extensionsListedFor(release);
          expect(listed, JSON.stringify(release)).not.toContain(held);
          expect(listed, JSON.stringify(release)).toContain("c4-modeler");
        }
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    },
  );

  // A held modeler may have no public package or no Orca plugin, so a suite that has both stands in.
  it.each(HELD_BACK)(
    "holds the packages, the Orca plugin and the web app of %s back with its extension",
    (modeler) => {
      const suite = suiteOf([modeler, "other"]);
      try {
        const released = plan(JSON.stringify(suite.components), suite.root);
        expect(released.webapp.map((webapp) => webapp.modeler)).toEqual(["other"]);
        expect(names(released)).toEqual({
          npm: ["@miragon/other-renderer"],
          vscode: ["other-modeler"],
          orca: ["other-orca"],
        });
        expect(names(plan("--all", suite.root))).toEqual({
          npm: [`@miragon/${modeler}-renderer`, "@miragon/other-renderer"],
          vscode: [`${modeler}-modeler`, "other-modeler"],
          orca: [`${modeler}-orca`, "other-orca"],
        });
      } finally {
        rmSync(suite.root, { recursive: true, force: true });
      }
    },
  );
});

/**
 * Where a modeler becomes public past the plan: a page of the docs site, with the push to main; a
 * plugin of the Claude marketplace, which is
 * read from main; and an entry of the extension pack, which a release of the pack publishes.
 */
function publicPastThePlan(modeler: string): string[] {
  const extension = extensionOf(modeler);
  const pack = readJson<ExtensionManifest>("extensions/modeler-collection/package.json");
  const marketplace = readJson<{ plugins: { source: string }[] }>(
    ".claude-plugin/marketplace.json",
  );
  const found = {
    "a page of the docs site": existsSync(join(ROOT, `docs/modelers/${modeler}.md`)),
    "a plugin of the Claude marketplace": marketplace.plugins.some(({ source }) =>
      source.startsWith(`./modelers/${modeler}/`),
    ),
    "an entry of the extension pack":
      pack.extensionPack?.includes(`${extension.publisher}.${extension.name}`) ?? false,
  };
  return Object.entries(found)
    .filter(([, isThere]) => isThere)
    .map(([place]) => place);
}

describe("a modeler the release plan holds back", () => {
  it.each(HELD_BACK)("%s is in none of the places the plan does not decide", (modeler) => {
    expect(publicPastThePlan(modeler)).toEqual([]);
  });

  it("would be found in each of those places, as a public modeler is", () => {
    expect(publicPastThePlan("wardley-maps")).toEqual([
      "a page of the docs site",
      "a plugin of the Claude marketplace",
      "an entry of the extension pack",
    ]);
  });
});
