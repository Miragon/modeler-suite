import { readFileSync } from "node:fs";
import { parseWorkspace } from "@miragon/c4-dsl";
import type { Workspace } from "@miragon/c4-schema-model";
import { expect } from "vitest";

const EXAMPLE = readFileSync(new URL("../../../../example/bookshop.c4", import.meta.url), "utf8");

const CRM_LINE = '        crm = softwareSystem "CRM" "Keeps the customer records."\n';
const LAST_RELATIONSHIP = '        mail -> customer "Delivers order confirmations to"\n';

export function withLines(...lines: string[]): Workspace {
  const text = EXAMPLE.replace(
    '        mail = softwareSystem "E-mail System"',
    `${CRM_LINE}        mail = softwareSystem "E-mail System"`,
  ).replace(LAST_RELATIONSHIP, `${LAST_RELATIONSHIP}${lines.join("")}`);
  const parse = parseWorkspace(text);
  expect(parse.ok).toBe(true);
  expect(parse.diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  return parse.workspace;
}
