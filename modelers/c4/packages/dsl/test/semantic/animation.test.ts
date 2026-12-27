import { describe, expect, it } from "vitest";
import { SourceIndexing } from "../../src/semantic/index.js";
import { dsl, errors, parse } from "./support/parse.js";

function sources(text: string) {
  const result = SourceIndexing.semanticSources(parse(text).sources);
  if (result === undefined) throw new Error("no source index");
  return result;
}

describe("animation steps (StaticView, CustomView and DeploymentView addAnimation)", () => {
  const animated = (steps: string, extra = "") => dsl`
    workspace {
        model {
            a = softwareSystem "A"
            b = softwareSystem "B"
            c = softwareSystem "C"
            a -> b
        }
        views {
            systemLandscape "Landscape" {
                include *
                ${extra}
                animation {
                    ${steps}
                }
            }
        }
    }
  `;

  it("follows coupling expressions: a step that adds nothing new is refused", () => {
    expect(errors(animated("a->\n                    c"))).toEqual([]);
    expect(errors(animated("a->\n                    b"))).toEqual(["invalid-statement"]);
  });

  it("refuses a step whose elements an exclude took out of the view", () => {
    expect(errors(animated("a\n                    b", "exclude b"))).toEqual([
      "invalid-statement",
    ]);
  });

  it("refuses `*`, which names no element", () => {
    expect(errors(animated("*\n                    a"))).toEqual(["invalid-statement"]);
  });

  it("checks custom views against the custom elements they show", () => {
    const text = (steps: string) => dsl`
      workspace {
          model {
              a = element "A"
              b = element "B"
              a -> b
          }
          views {
              custom "Custom" {
                  include *
                  animation {
                      ${steps}
                  }
              }
          }
      }
    `;
    expect(errors(text("a\n                      a->"))).toEqual([]);
    expect(errors(text("a->\n                      b"))).toEqual(["invalid-statement"]);
  });

  const deployment = (steps: string) => dsl`
    workspace {
        model {
            shop = softwareSystem "Shop" {
                web = container "Web"
                db = container "Database"
            }
            web -> db
            live = deploymentEnvironment "Live" {
                deploymentNode "Server" {
                    webInstance = containerInstance web
                    dbInstance = containerInstance db
                }
            }
        }
        views {
            deployment shop live "Live" {
                include *
                animation {
                    ${steps}
                }
            }
        }
    }
  `;

  it("checks identifier steps of a deployment view: a container names its instances", () => {
    expect(errors(deployment("web\n                    dbInstance"))).toEqual([]);
    expect(errors(deployment("webInstance\n                    web"))).toEqual([
      "invalid-statement",
    ]);
  });

  it("leaves expression steps of a deployment view unchecked, for the edit layer to guard", () => {
    const text = deployment("web\n                    webInstance->");
    expect(errors(text)).toEqual([]);
    expect(
      sources(text)
        .uncheckedAnimationSteps()
        .map((step) => step.view),
    ).toEqual(["Live"]);
    expect(sources(animated("a->\n                    c")).uncheckedAnimationSteps()).toEqual([]);
  });

  it("leaves identifier steps unchecked when an expression decides what the deployment view shows", () => {
    const text = deployment("web\n                    dbInstance").replace(
      "            include *\n",
      "            include *\n            exclude element.tag==Retired\n",
    );
    expect(text).toContain("exclude element.tag==Retired");
    expect(errors(text)).toEqual([]);
    expect(
      sources(text)
        .uncheckedAnimationSteps()
        .map((step) => step.view),
    ).toEqual(["Live", "Live"]);
  });

  it("checks nothing in an open world, where included content may hold what a step names", () => {
    const text = animated("a->\n                    b").replace(
      "workspace {",
      "workspace {\n    !include more.dsl",
    );
    expect(errors(text)).toEqual([]);
    expect(sources(text).uncheckedAnimationSteps()).toEqual([]);
  });
});
