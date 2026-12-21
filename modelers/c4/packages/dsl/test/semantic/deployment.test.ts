import { describe, expect, it } from "vitest";
import { SourceIndexing } from "../../src/semantic/index.js";
import { codes, diagnostics, dsl, parse } from "./support/parse.js";

const NO_RELATIONSHIP = dsl`
  workspace {
      model {
          shop = softwareSystem "Shop" {
              web = container "Web"
              api = container "API"
          }
          web -> api "Calls"
          live = deploymentEnvironment "Live" {
              deploymentNode "Server" {
                  webInstance = containerInstance web
                  containerInstance api
              }
              web -/> api {
              }
          }
      }
  }
`;

function sources(text: string) {
  const result = SourceIndexing.semanticSources(parse(text).sources);
  if (result === undefined) throw new Error("no source index");
  return result;
}

describe("-/> in a deployment environment (R-DSL §6.5)", () => {
  it("reads `a -/> b {` with its references, though the syntax tree leaves the brace out", () => {
    const index = sources(NO_RELATIONSHIP);
    const statement = index.statements.find((candidate) => candidate.tokens[1]?.value === "-/>");
    expect(statement && index.roleOf(statement)).toBe("noRelationship");
    expect(
      index.references("web").filter((reference) => reference.kind === "no-relationship"),
    ).toHaveLength(1);
    expect(codes(NO_RELATIONSHIP)).toEqual([]);
  });

  it("reports a -/> that finds no relationship to remove, as Structurizr refuses it", () => {
    const text = NO_RELATIONSHIP.replace('        web -> api "Calls"\n', "");
    expect(codes(text)).toEqual(["error:invalid-statement"]);
    expect(diagnostics(text, "invalid-statement")[0]?.line).toBe(12);
  });

  it("matches the description when the -/> names one", () => {
    expect(codes(NO_RELATIONSHIP.replace("web -/> api {", 'web -/> api "Calls" {'))).toEqual([]);
    expect(codes(NO_RELATIONSHIP.replace("web -/> api {", 'web -/> api "Polls" {'))).toEqual([
      "error:invalid-statement",
    ]);
  });

  it("takes an instance for its element and refuses an end without an instance", () => {
    expect(codes(NO_RELATIONSHIP.replace("web -/> api {", "webInstance -/> api {"))).toEqual([]);
    expect(codes(NO_RELATIONSHIP.replace("web -/> api {", "shop -/> api {"))).toEqual([
      "error:invalid-statement",
    ]);
  });

  it("counts only relationships written above it", () => {
    const text = NO_RELATIONSHIP.replace('        web -> api "Calls"\n', "").replace(
      "    }\n}",
      '        web -> api "Calls"\n    }\n}',
    );
    expect(codes(text)).toEqual(["error:invalid-statement"]);
  });
});
