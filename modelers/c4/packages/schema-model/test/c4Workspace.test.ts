import { describe, expect, it } from "vitest";
import { impliedRelationships } from "../src/implied.js";
import { C4Workspace } from "../src/index.js";
import type { ElementId, ModelElement, Relationship, ViewEntry, Workspace } from "../src/types.js";
import {
  component,
  container,
  element,
  person,
  relationship,
  system,
  view,
  workspace,
} from "./support/model.js";
import { costInYardsticks, describeCost, millisecondsOf } from "./support/yardstick.js";

const MODEL = C4Workspace.of(
  workspace({
    elements: [
      element("customer", "person"),
      element("shop", "softwareSystem"),
      element("api", "container", { parent: "shop" }),
      element("worker", "custom"),
    ],
  }),
);

describe("C4Workspace: an element and its kind's words", () => {
  it("finds an element by its identifier", () => {
    expect(MODEL.element("api")?.parentId).toBe("shop");
    expect(MODEL.element("nobody")).toBeUndefined();
  });

  it("names each kind in the workspace's terms, a custom element as an element", () => {
    const words = ["customer", "shop", "api", "worker"].map((id) =>
      MODEL.kindWord(MODEL.element(id)!),
    );
    expect(words).toEqual(["Person", "Software System", "Container", "Element"]);
  });
});

const ELEMENTS = [
  person("customer"),
  system("shop"),
  container("web", "shop"),
  container("api", "shop"),
  component("orders", "api"),
  component("search", "api"),
  system("crm"),
  container("crmApi", "crm"),
  system("mail"),
];

const VIEWS = [
  view("Landscape", "systemLandscape"),
  view("Context", "systemContext", { scope: "shop" }),
  view("Containers", "container", { scope: "shop" }),
  view("Components", "component", { scope: "api" }),
];

function model(...relationships: Relationship[]): Workspace {
  return workspace({ elements: ELEMENTS, relationships, views: VIEWS });
}

function entry(model: Workspace, key: string): ViewEntry {
  const found = C4Workspace.of(model).catalog().resolve(key);
  if (found === undefined) throw new Error(`no view ${key}`);
  return found;
}

function hidden(model: Workspace, key: string): string[] {
  return C4Workspace.of(model)
    .hiddenScopeRelationships(entry(model, key))
    .map(({ relationship: { canvasKey }, end }) => `${canvasKey} (${end})`);
}

describe("relationships on the scope that its container or component view can't draw", () => {
  it("finds one on the system itself, as source and as destination", () => {
    const shop = model(
      relationship("web", "api"),
      relationship("shop", "crm", { description: "Syncs" }),
      relationship("mail", "shop", { description: "Bounces" }),
    );
    expect(hidden(shop, "Containers")).toEqual(["shop->crm (source)", "mail->shop (destination)"]);
  });

  it("finds none in a landscape or a context view, which draw it", () => {
    const shop = model(relationship("shop", "crm"));
    expect(hidden(shop, "Landscape")).toEqual([]);
    expect(hidden(shop, "Context")).toEqual([]);
  });

  it("leaves one out that a container already shows in the same direction", () => {
    const shop = model(relationship("shop", "crm"), relationship("web", "crm"));
    expect(hidden(shop, "Containers")).toEqual([]);
  });

  it("counts an implied line from a container to an element inside the other end", () => {
    const shop = model(relationship("shop", "crm"), relationship("web", "crmApi"));
    expect(hidden(shop, "Containers")).toEqual([]);
  });

  it("keeps one whose other end the view draws only the other way round", () => {
    const shop = model(relationship("shop", "crm"), relationship("crm", "web"));
    expect(hidden(shop, "Containers")).toEqual(["shop->crm (source)"]);
  });

  it("keeps one whose detail the view excludes", () => {
    const excluding = workspace({
      elements: ELEMENTS,
      relationships: [relationship("shop", "crm"), relationship("web", "crm")],
      views: [view("Containers", "container", { scope: "shop", statements: ["include web api"] })],
    });
    expect(hidden(excluding, "Containers")).toEqual(["shop->crm (source)"]);
  });

  it("finds the scope container's own relationships in a component view", () => {
    const shop = model(
      relationship("api", "mail", { description: "Sends" }),
      relationship("web", "api", { description: "Calls" }),
      relationship("web", "orders", { description: "Places orders" }),
    );
    expect(hidden(shop, "Components")).toEqual(["api->mail (source)"]);
  });

  it("never counts an implied relationship of the scope", () => {
    const shop = model(relationship("orders", "mail"));
    expect(hidden(shop, "Components")).toEqual([]);
    expect(hidden(shop, "Containers")).toEqual([]);
  });
});

describe("the ends a relationship drawn a level up could move down", () => {
  it("offers a software system with containers in a landscape and a context view", () => {
    const shop = model(relationship("shop", "crm"), relationship("customer", "mail"));
    const [moved, other] = shop.relationships;
    for (const key of ["Landscape", "Context"]) {
      expect(
        C4Workspace.of(shop)
          .endsWithChildren(moved!, entry(shop, key))
          .map(({ elementId, end }) => [elementId, end]),
      ).toEqual([
        ["shop", "source"],
        ["crm", "destination"],
      ]);
      expect(C4Workspace.of(shop).endsWithChildren(other!, entry(shop, key))).toEqual([]);
    }
  });

  it("offers a container with components in a container view, not a system", () => {
    const shop = model(relationship("api", "web"), relationship("shop", "crm"));
    const [apiToWeb, shopToCrm] = shop.relationships;
    expect(
      C4Workspace.of(shop)
        .endsWithChildren(apiToWeb!, entry(shop, "Containers"))
        .map(({ elementId }) => elementId),
    ).toEqual(["api"]);
    expect(C4Workspace.of(shop).endsWithChildren(shopToCrm!, entry(shop, "Containers"))).toEqual(
      [],
    );
  });

  it("offers nothing for an implied relationship", () => {
    const shop = model(relationship("web", "crm"));
    const implied = shop.relationships.find((candidate) => candidate.implied)!;
    expect(implied.sourceId).toBe("shop");
    expect(C4Workspace.of(shop).endsWithChildren(implied, entry(shop, "Landscape"))).toEqual([]);
  });

  it("lists a system's containers in document order", () => {
    expect(
      C4Workspace.of(model())
        .children("shop")
        .map(({ id }) => id),
    ).toEqual(["web", "api"]);
    expect(C4Workspace.of(model()).children("mail")).toEqual([]);
  });
});

/**
 * The model of a generated workspace of about 3 000 lines (SPEC 9.1 "Performance"): 40 systems
 * with 5 containers of 4 components each, 100 people, a relationship per component.
 */
function generated(): Workspace {
  const elements: ModelElement[] = [];
  const relationships: Relationship[] = [];
  for (let index = 0; index < 100; index++) elements.push(person(`p${index}`));
  for (let s = 0; s < 40; s++) {
    elements.push(system(`s${s}`));
    for (let c = 0; c < 5; c++) {
      elements.push(container(`s${s}.c${c}`, `s${s}`));
      for (let k = 0; k < 4; k++) {
        elements.push(component(`s${s}.c${c}.k${k}`, `s${s}.c${c}`));
        relationships.push(relationship(`p${(s * 20 + c * 4 + k) % 100}`, `s${s}.c${c}.k${k}`));
        relationships.push(
          relationship(`s${s}.c${c}.k${k}`, `s${(s + 1) % 40}.c${(c + 1) % 5}.k${k}`),
        );
      }
    }
  }
  return workspace({ elements, relationships });
}

/**
 * The budget in yardsticks (`support/yardstick.ts`), so it holds on a CI runner several times
 * slower than the laptop it was measured on. On an Apple M-series laptop the yardstick takes about
 * 20 ms and the projection 0.26 to 0.32 of it, up to 0.48 on slower cores; 1.5 is SPEC 9.1's 30 ms
 * there.
 */
const BUDGET_IN_YARDSTICKS = 1.5;

function project(model: Workspace, parents: ReadonlyMap<ElementId, ElementId>): void {
  impliedRelationships(
    model.relationships
      .filter((item) => !item.implied)
      .map((item) => ({ relationship: item, strategy: "unless-any" })),
    { parents },
  );
  const catalog = C4Workspace.of(model).catalog();
  for (const key of ["SystemLandscape", "SystemContext-s1", "Containers-s1", "Components-s1-c1"]) {
    C4Workspace.of(model).members(catalog.resolve(key)!);
  }
}

describe("projection performance", () => {
  it(
    "builds the implied relationships, the catalog and the default views' members fast",
    { timeout: 60_000 },
    () => {
      const cost = costInYardsticks(() => {
        const model = generated();
        const parents = new Map(
          model.elements.flatMap((item) =>
            item.parentId ? [[item.id, item.parentId] as const] : [],
          ),
        );
        return millisecondsOf(() => project(model, parents));
      });
      expect(cost.yardsticks, describeCost(cost)).toBeLessThan(BUDGET_IN_YARDSTICKS);
    },
  );
});
