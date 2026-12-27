import { basename, join, relative } from "node:path";
import { filesUnder, sourceFiles, workspacesOf, type Finding } from "./encapsulation-scan";

/**
 * T1 of docs/architecture/rules.md: every test of a workspace is named after a file of its `src`
 * (`foo.test.ts` and `foo.browser.test.ts` after `foo.ts`), in any folder, or after one of its
 * scripts (`foo.mjs`, such as a build step), and a file has at most one unit and one browser test. Drift tests (`*.sync.test.ts`) and the bindings of a conformance
 * kit (`*.conformance.test.ts`, `conformance.browser.test.ts`) check no file of their own; e2e
 * specs and smokes are no unit tests.
 */

const NOT_UNIT_TESTS = ["e2e", "test-smoke", "test-results"];
const TEST_FOLDERS = ["test", "test-support", ...NOT_UNIT_TESTS];
const TEST_NAME = /^(?<subject>.+?)(?<browser>\.browser)?\.test\.tsx?$/;

function isTest(name: string) {
  return TEST_NAME.test(name);
}

function checksNoFileOfItsOwn(subject: string) {
  return /\.(sync|conformance)$/.test(subject) || subject === "conformance";
}

function stemOf(file: string) {
  return basename(file).replace(/\.tsx?$|\.mjs$/, "");
}

function isScript(name: string) {
  return name.endsWith(".mjs") && !name.includes(".config.");
}

/** Every test under a root without its file in `src`, and every second test of one file. */
export function scanTestMapping(root: string): Finding[] {
  return workspacesOf(root).flatMap(({ folder }) => {
    const workspace = join(root, folder);
    const sourceNames = new Set(
      [
        ...sourceFiles(join(workspace, "src")),
        ...filesUnder(workspace, isScript, TEST_FOLDERS),
        // `build/` is skipped as a tool's output elsewhere; here it holds a workspace's build steps
        ...filesUnder(join(workspace, "build"), isScript, TEST_FOLDERS),
      ].map(stemOf),
    );
    const testOf = new Map<string, string>();
    return filesUnder(workspace, isTest, NOT_UNIT_TESTS).flatMap((file): Finding[] => {
      const { subject = "", browser } = TEST_NAME.exec(basename(file))?.groups ?? {};
      if (checksNoFileOfItsOwn(subject)) return [];
      const test = relative(root, file);
      if (!sourceNames.has(subject)) {
        return [
          {
            id: `T1 ${test}`,
            detail: `no ${subject}.ts(x) in ${join(folder, "src")} and no script ${subject}.mjs`,
          },
        ];
      }
      const environment = browser ? "browser" : "unit";
      const first = testOf.get(`${subject} ${environment}`);
      if (first) {
        return [
          {
            id: `T1 ${test}`,
            detail: `a second ${environment} test of ${subject}, beside ${first}`,
          },
        ];
      }
      testOf.set(`${subject} ${environment}`, test);
      return [];
    });
  });
}
