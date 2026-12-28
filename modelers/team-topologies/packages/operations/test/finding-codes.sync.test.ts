/**
 * The finding codes against the two places that explain them: the README lists every code, and each
 * ends in a problem of the suite's vocabulary (CONTRIBUTING.md, "Finding codes"). Their list and the
 * form of a code are held in reading.test.ts.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

import { TEAM_TOPOLOGY_FINDING_CODES } from "../src/findings.js";

/** the first column of the Markdown table whose head starts with `head`, in its order */
const firstColumn = (path: string, head: string): string[] => {
  const text = readFileSync(new URL(path, import.meta.url), "utf8");
  const rows = text.split(`\n| ${head} `)[1]!.split("\n\n")[0]!;
  return [...rows.matchAll(/^\| `([^`]+)`/gm)].map(([, first]) => first!);
};

it("lists every code in the README, in the order of the list", () => {
  expect(firstColumn("../README.md", "Code")).toEqual([...TEAM_TOPOLOGY_FINDING_CODES]);
});

it("ends every code in a problem of the suite's vocabulary", () => {
  const problems = firstColumn("../../../../../CONTRIBUTING.md", "Problem");
  expect(problems).toContain("unreadable");
  const outside = TEAM_TOPOLOGY_FINDING_CODES.filter(
    (code) => !problems.some((problem) => code.endsWith(`-${problem}`)),
  );
  expect(outside).toEqual([]);
});
