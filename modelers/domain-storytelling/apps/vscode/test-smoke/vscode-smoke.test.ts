import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { formatVsCodeSmoke, runVsCodeSmoke } from "@miragon/modeler-shell/testing/vscode-electron";
import { documentProblems } from "@miragon/domain-storytelling-schema-model";
import { createVSIX } from "@vscode/vsce";
import { afterAll, beforeAll, expect, it } from "vitest";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";

const extensionRoot = fileURLToPath(new URL("..", import.meta.url));
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url));

// The release passes the VSIX it is about to publish, so the file users get is the one tested.
const prebuiltVsix = process.env.VSCODE_SMOKE_VSIX;

let packageDirectory: string;

async function packVsix(directory: string): Promise<string> {
  const vsix = join(directory, "domain-storytelling-modeler.vsix");
  await createVSIX({ cwd: extensionRoot, dependencies: false, packagePath: vsix });
  return vsix;
}

/** A saved text is a story when it opens without an error, as the Problems view tells. */
function parseStory(text: string): unknown {
  const errors = documentProblems(text).filter((problem) => problem.severity === "error");
  if (errors.length > 0) throw new Error(errors.map((problem) => problem.message).join("\n"));
  return JSON.parse(text);
}

// VS Code runs the extension unpacked from the VSIX, without node_modules: a module the bundle
// requires but does not contain fails to activate there, while the workspace folder would find it.
beforeAll(async () => {
  packageDirectory = await mkdtemp(join(tmpdir(), "domain-storytelling-vsix-"));
  const vsix = prebuiltVsix ? resolve(prebuiltVsix) : await packVsix(packageDirectory);
  await promisify(execFile)("unzip", ["-q", vsix, "extension/*", "-d", packageDirectory]);
}, 120_000);

afterAll(async () => {
  if (packageDirectory) await rm(packageDirectory, { recursive: true, force: true });
});

it(
  "opens, edits, saves, undoes and themes a domain story in a real VS Code",
  { timeout: 600_000 },
  async () => {
    const result = await runVsCodeSmoke({
      extensionPath: join(packageDirectory, "extension"),
      fixture: {
        fileName: "buying-a-cinema-ticket.egn",
        text: await readFile(join(repositoryRoot, "example/buying-a-cinema-ticket.egn"), "utf8"),
      },
      parse: parseStory,
      themes: domainStorytellingNotation.themes,
      name: "domain-storytelling",
      screenshotDir: join(repositoryRoot, "test-results/vscode-smoke"),
      vscodeVersion: process.env.VSCODE_VERSION || undefined,
      keepTemporaryFiles: process.env.VSCODE_SMOKE_KEEP === "1",
      log: (line) => console.log(`[vscode-smoke] ${line}`),
    });
    console.log(formatVsCodeSmoke(result));
    expect(result.failures, result.failures.join("\n")).toEqual([]);
  },
);
