import { describe, expect, it } from "vitest";
import { C4Document, parseWorkspace, applyTextEdits } from "../../src/index.js";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { C4Workspace, type ViewEntry, type Workspace } from "@miragon/c4-schema-model";
import {
  ACCEPTANCE_SEEDS,
  fuzzFileName,
  readBases,
  runFuzzSequence,
  type FuzzApi,
  type FuzzStep,
} from "../../scripts/write-fuzz-outputs.mjs";

const TEXT = [
  "!const SHOP_NAME Bookshop",
  "workspace {",
  "    model {",
  '        customer = person "Customer"',
  '        shop = softwareSystem "${SHOP_NAME}"',
  "    }",
  "}",
  "",
].join("\n");

describe("C4Document: where the text writes an element", () => {
  const document = C4Document.of(parseWorkspace(TEXT));

  it("names the line of an element's defining statement", () => {
    expect(document.definitionLine("customer")).toBe(4);
    expect(document.definitionLine("shop")).toBe(5);
    expect(document.definitionLine("nobody")).toBeUndefined();
  });

  it("names the constant a field is written with", () => {
    expect(document.substitutedConstant("shop", "name")).toBe("${SHOP_NAME}");
    expect(document.substitutedConstant("nobody", "name")).toBeUndefined();
  });
});

/*
 * The written file stays valid Structurizr DSL (BRIEF decision 1, SPEC 9.1 "Edit acceptance"):
 * `edit-acceptance.json` records what Structurizr 6.2.4 made of every golden after-file and of
 * the seeded fuzz outputs. Regenerate it with the commands in `test/README.md` (needs Java).
 */
interface Result {
  readonly file: string;
  readonly sha256: string;
  readonly accepted: boolean;
  readonly error?: string;
}

const RECORD = JSON.parse(
  readFileSync(new URL("../fixtures/snapshots/edit-acceptance.json", import.meta.url), "utf8"),
) as { readonly structurizr: { readonly version: string }; readonly results: readonly Result[] };
const BY_FILE = new Map(RECORD.results.map((result) => [result.file, result]));
const GOLDEN = new URL("./golden/", import.meta.url);
const API: FuzzApi = {
  parseWorkspace,
  applyEdit: (document, edit, context) => C4Document.of(document).applyEdit(edit, context),
  viewCatalog: (workspace: Workspace) => C4Workspace.of(workspace).catalog(),
  viewMembers: (workspace: Workspace, view: ViewEntry) => C4Workspace.of(workspace).members(view),
};
const BASES = readBases(fileURLToPath(new URL("../fixtures/structurizr", import.meta.url)));

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function rejection(result: Result | undefined): string | undefined {
  if (result === undefined) return "missing from edit-acceptance.json";
  return result.accepted ? undefined : `rejected: ${result.error ?? ""}`;
}

describe("edit acceptance by Structurizr", () => {
  it("was recorded with Structurizr 6.2.4", () => {
    expect(RECORD.structurizr.version).toBe("6.2.4");
  });

  const goldens = readdirSync(GOLDEN)
    .filter((name) => name.endsWith(".after.dsl"))
    .sort();

  it("covers every golden after-file", () => {
    expect(goldens.length).toBeGreaterThan(0);
    const missing = goldens.filter((name) => !BY_FILE.has(`test/edit/golden/${name}`));
    expect(missing, "run the snapshot script's --edits mode (test/README.md)").toEqual([]);
  });

  for (const name of goldens) {
    it(`accepts ${name} as it is now`, () => {
      const result = BY_FILE.get(`test/edit/golden/${name}`);
      expect(rejection(result)).toBeUndefined();
      const text = readFileSync(new URL(name, GOLDEN), "utf8");
      expect(result?.sha256, "stale hash: run the snapshot script's --edits mode").toBe(
        sha256(text),
      );
    });
  }

  it(
    "accepts every recorded fuzz output, and each seed still produces it",
    { timeout: 60_000 },
    () => {
      const problems: string[] = [];
      for (let seed = 1; seed <= ACCEPTANCE_SEEDS; seed += 1) {
        const file = `fuzz/${fuzzFileName(seed)}`;
        const result = BY_FILE.get(file);
        const refused = rejection(result);
        if (refused !== undefined) {
          problems.push(`${file}: ${refused}`);
          continue;
        }
        if (sha256(runFuzzSequence(seed, API, BASES).text) !== result?.sha256) {
          problems.push(`${file}: the seed no longer reproduces the recorded text`);
        }
      }
      expect(problems).toEqual([]);
    },
  );
});

const SEQUENCES = 2000;
const CHUNK = 100;

/** Every element the edit did not target exists afterwards with the same kind and parent. */
function untouchedSurvive(step: FuzzStep): string | undefined {
  if (!step.outcome.ok) return undefined;
  const renamed = new Map(
    step.outcome.idChanges
      .filter((change) => change.kind === "element")
      .map((change) => [change.from, change.to]),
  );
  const after = new Map(
    step.outcome.document.workspace.elements.map((element) => [element.id, element]),
  );
  const targeted = new Set<string>();
  const edit = step.edit;
  if (edit.type === "deleteFromModel" || edit.type === "smartDelete") {
    for (const id of edit.ids) targeted.add(id);
    for (const element of step.before.workspace.elements) {
      for (
        let parent = element.parentId;
        parent !== undefined;
        parent = step.before.workspace.elements.find(
          (candidate) => candidate.id === parent,
        )?.parentId
      ) {
        if (targeted.has(parent)) targeted.add(element.id);
      }
    }
  }
  for (const element of step.before.workspace.elements) {
    if (targeted.has(element.id)) continue;
    const id = renamed.get(element.id) ?? element.id;
    const counterpart = after.get(id);
    const parent =
      element.parentId === undefined
        ? undefined
        : (renamed.get(element.parentId) ?? element.parentId);
    if (counterpart === undefined) return `${element.id} went missing`;
    if (counterpart.kind !== element.kind || counterpart.parentId !== parent)
      return `${element.id} changed kind or parent`;
  }
  return undefined;
}

describe("edit fuzz", () => {
  for (let start = 1; start <= SEQUENCES; start += CHUNK) {
    it(`sequences ${start}..${start + CHUNK - 1}`, { timeout: 60_000 }, () => {
      const problems: string[] = [];
      for (let seed = start; seed < start + CHUNK; seed += 1) {
        const { steps } = runFuzzSequence(seed, API, BASES);
        steps.forEach((step, index) => {
          const where = `seed ${seed} step ${index} ${step.edit.type}`;
          const { outcome } = step;
          if (!outcome.ok) {
            if (outcome.reason === "verification-failed") {
              problems.push(
                `${where}: ${(outcome as { detail?: string }).detail ?? outcome.message}`,
              );
            }
            return;
          }
          if (applyTextEdits(step.before.text, outcome.edits) !== outcome.text)
            problems.push(`${where}: edits`);
          if (applyTextEdits(outcome.text, outcome.inverse) !== step.before.text)
            problems.push(`${where}: inverse`);
          if (!outcome.document.ok) problems.push(`${where}: result doesn't import`);
          const survival = untouchedSurvive(step);
          if (survival !== undefined) problems.push(`${where}: ${survival}`);
        });
      }
      expect(problems).toEqual([]);
    });
  }
});
