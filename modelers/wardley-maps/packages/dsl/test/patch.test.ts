import { describe, expect, it } from "vitest";
import type { MapElement, WardleyMap, MapEdge } from "@miragon/wardley-schema-model";
import { parseDSL, patchDSL, serializeDSL } from "../src/index.js";
import { DslPatch, type PatchOutcome } from "../src/patch.js";
import { MapEdit, component, lineDiff } from "./support/map-edits.js";
import { meaningOf } from "./support/meaning.js";
import {
  documentationMap,
  vscodeExampleMap,
  collectParserTestFixtures,
} from "./support/test-fixtures.js";
import { generateMapText, seededRandom } from "./support/generated-maps.js";
import { collectMapFiles, collectMarkdownExamples } from "./support/plugin-examples.js";

const HANDWRITTEN = `// Tea shop, maintained by hand
title Tea Shop
style wardley

// --- users
anchor Business [0.95, 0.63]
anchor Public [0.95, 0.78]

// --- value chain
component Cup of Tea [0.79, 0.61] // self-service entry point
component Cup [0.73, 0.78]
component Tea [0.63, 0.81]
component Hot Water [0.52, 0.80]
component Water [0.38, 0.82]
component Kettle [0.43, 0.35]
evolve Kettle 0.62
component Power [0.10, 0.71] (outsource)

pipeline Kettle [0.30, 0.65]
note Standard power lets kettles evolve [0.25, 0.30]

/* links */
Business -> Cup of Tea
Public -> Cup of Tea
Cup of Tea -> Cup
Cup of Tea -> Tea
Cup of Tea -> Hot Water
Hot Water -> Water
Hot Water -> Kettle
Kettle -> Power
`;

/** Patches and checks the result means exactly what the canonical serialization means. */
function patch(text: string, map: WardleyMap): string {
  const { text: patched, outcome } = new DslPatch(text, map).withOutcome();
  expect(meaningOf(patched)).toEqual(meaningOf(serializeDSL(map)));
  expect(outcome).toBe("patched");
  return patched;
}

function edit(text: string, change: (map: WardleyMap) => WardleyMap) {
  const patched = patch(text, change(parseDSL(text)));
  return { patched, ...lineDiff(text, patched) };
}

describe("patchDSL: moving", () => {
  it("rewrites exactly the line of the moved element and keeps every other line verbatim", () => {
    const result = edit(
      HANDWRITTEN,
      (map) => MapEdit.of(map).movedTo("Hot Water", { visibility: 0.52, evolution: 0.82 }).map,
    );
    expect(result.removed).toEqual(["component Hot Water [0.52, 0.80]"]);
    expect(result.added).toEqual(["component Hot Water [0.52, 0.82]"]);
  });

  it("keeps an inline comment on the moved line", () => {
    const result = edit(
      HANDWRITTEN,
      (map) => MapEdit.of(map).movedTo("Cup of Tea", { visibility: 0.79, evolution: 0.63 }).map,
    );
    expect(result.added).toEqual(["component Cup of Tea [0.79, 0.63] // self-service entry point"]);
    expect(result.removed).toHaveLength(1);
  });

  it("ignores the element order of the modeler export (layer order, not source order)", () => {
    const result = edit(
      HANDWRITTEN,
      (map) =>
        MapEdit.of(map).movedTo("Cup", { visibility: 0.7, evolution: 0.78 }).inRendererOrder().map,
    );
    expect(result).toMatchObject({
      removed: ["component Cup [0.73, 0.78]"],
      added: ["component Cup [0.7, 0.78]"],
    });
  });

  it("matches elements by name when the edited map carries other ids", () => {
    const result = edit(HANDWRITTEN, (map) => {
      const moved = MapEdit.of(map).movedTo("Tea", { visibility: 0.6, evolution: 0.81 }).map;
      const idOf = (id: string) => `renamed_${id}`;
      return {
        ...moved,
        elements: moved.elements.map((el) => ({ ...el, id: idOf(el.id) }) as MapElement),
        edges: moved.edges.map((e) => ({
          ...e,
          id: idOf(e.id),
          from: idOf(e.from),
          to: idOf(e.to),
        })),
      };
    });
    expect(result.removed).toEqual(["component Tea [0.63, 0.81]"]);
    expect(result.added).toEqual(["component Tea [0.6, 0.81]"]);
  });

  it("keeps lines in place when the modeler still holds the ids of its first read", () => {
    let text =
      "title T\n// users\ncomponent Tea [0.5, 0.5]\ncomponent Cup [0.40, 0.70]\nCup -> Tea\n";
    let modelerMap = parseDSL(text);
    const writeBack = (change: (map: WardleyMap) => WardleyMap) => {
      modelerMap = change(modelerMap);
      const before = text;
      text = patch(text, modelerMap);
      return lineDiff(before, text);
    };
    writeBack((map) => MapEdit.of(map).renamed("Tea", "Green Tea").map);
    // The re-read text now gives the id the modeler holds for "Green Tea" to the new "Tea".
    writeBack(
      (map) => MapEdit.of(map).withElements(component("Component_new", "Tea", 0.3, 0.3)).map,
    );
    expect(
      writeBack((map) => MapEdit.of(map).movedTo("Cup", { visibility: 0.4, evolution: 0.75 }).map),
    ).toEqual({
      removed: ["component Cup [0.40, 0.70]"],
      added: ["component Cup [0.4, 0.75]"],
    });
    expect(text).toBe(
      "title T\n// users\ncomponent Green Tea [0.5, 0.5]\ncomponent Cup [0.4, 0.75]\n" +
        "component Tea [0.3, 0.3]\nCup -> Green Tea\n",
    );
  });

  it("turns the one-step nudge of the VS Code example map into a one-line diff", () => {
    const example = vscodeExampleMap();
    const result = edit(
      example,
      (map) => MapEdit.of(map).movedTo("Cup", { visibility: 0.73, evolution: 0.8 }).map,
    );
    expect(result.removed).toEqual(["component Cup [0.73, 0.78]"]);
    expect(result.added).toEqual(["component Cup [0.73, 0.8]"]);
  });

  it("moves notes, annotations, attitudes, drawings, submaps and accelerators in place", () => {
    const text = [
      "title Kinds",
      "note A note [0.40, 0.20]",
      "annotation 1 [[0.50, 0.50], [0.60, 0.60]] Two places",
      "pioneers [0.90, 0.10, 0.70, 0.30]",
      "line [[0.10, 0.10], [0.20, 0.20]] (dashed)",
      "submap Billing [0.30, 0.30]",
      "accelerator Boost [0.70, 0.70]",
      "",
    ].join("\n");
    const shifted = (map: WardleyMap) => ({
      ...map,
      elements: map.elements.map((el): MapElement => {
        switch (el.elementType) {
          case "annotation":
            return { ...el, positions: [{ visibility: 0.55, evolution: 0.5 }, el.positions[1]!] };
          case "attitude":
            return { ...el, corner2: { visibility: 0.6, evolution: 0.3 } };
          case "drawing":
            return { ...el, points: [el.points[0]!, { visibility: 0.25, evolution: 0.2 }] };
          default:
            return { ...el, position: { visibility: 0.45, evolution: el.position.evolution } };
        }
      }),
    });
    const result = edit(text, shifted);
    expect(result.removed).toHaveLength(6);
    expect(result.added).toEqual([
      "note A note [0.45, 0.2]",
      "annotation 1 [[0.55, 0.5], [0.6, 0.6]] Two places",
      "pioneers [0.9, 0.1, 0.6, 0.3]",
      "line [[0.1, 0.1], [0.25, 0.2]] (dashed)",
      "submap Billing [0.45, 0.3]",
      "accelerator Boost [0.45, 0.7]",
    ]);
  });
});

describe("patchDSL: renaming", () => {
  it("rewrites the element line and only the lines that reference it", () => {
    const result = edit(
      HANDWRITTEN,
      (map) => MapEdit.of(map).renamed("Hot Water", "Boiling Water").map,
    );
    expect(result.removed).toEqual([
      "component Hot Water [0.52, 0.80]",
      "Cup of Tea -> Hot Water",
      "Hot Water -> Water",
      "Hot Water -> Kettle",
    ]);
    expect(result.added).toEqual([
      "component Boiling Water [0.52, 0.8]",
      "Cup of Tea -> Boiling Water",
      "Boiling Water -> Water",
      "Boiling Water -> Kettle",
    ]);
  });

  it("rewrites evolve lines and keeps a url definition the element references", () => {
    const text = [
      "title Urls",
      "url Docs [https://example.org/docs]",
      "component Wiki [0.5, 0.5] url(Docs)",
      "component Search [0.4, 0.6]",
      "evolve Wiki 0.8",
      "Wiki -> Search",
      "",
    ].join("\n");
    const result = edit(text, (map) => MapEdit.of(map).renamed("Wiki", "Knowledge Base").map);
    expect(result.removed).toEqual([
      "component Wiki [0.5, 0.5] url(Docs)",
      "evolve Wiki 0.8",
      "Wiki -> Search",
    ]);
    expect(result.added).toEqual([
      "component Knowledge Base [0.5, 0.5] url(Docs)",
      "evolve Knowledge Base 0.8",
      "Knowledge Base -> Search",
    ]);
  });

  it("rewrites a pipeline child and the links that use it", () => {
    const result = edit(
      documentationMap(),
      (map) => MapEdit.of(map).renamed("Browser App", "Web App").map,
    );
    expect(result.removed).toEqual([
      "  component Browser App [0.56]",
      "Browser App -> Share Link",
      "Browser App -> Web Browser",
      "Sharing & Discussing -> Browser App",
    ]);
    expect(result.added).toEqual([
      "  component Web App [0.56]",
      "Web App -> Share Link",
      "Web App -> Web Browser",
      "Sharing & Discussing -> Web App",
    ]);
  });
});

describe("patchDSL: deleting", () => {
  it("removes the element line and the lines of its links", () => {
    const result = edit(HANDWRITTEN, (map) => MapEdit.of(map).withoutElement("Water").map);
    expect(result.removed).toEqual(["component Water [0.38, 0.82]", "Hot Water -> Water"]);
    expect(result.added).toEqual([]);
  });

  it("removes the evolve line with its component", () => {
    const result = edit(
      HANDWRITTEN,
      (map) => MapEdit.of(map).withoutElement("Kettle").withoutElement("Kettle").map, // the pipeline of the same name
    );
    expect(result.removed).toEqual([
      "component Kettle [0.43, 0.35]",
      "evolve Kettle 0.62",
      "pipeline Kettle [0.30, 0.65]",
      "Hot Water -> Kettle",
      "Kettle -> Power",
    ]);
    expect(result.added).toEqual([]);
  });

  it("keeps the comment of a deleted line", () => {
    const result = edit(HANDWRITTEN, (map) => MapEdit.of(map).withoutElement("Cup of Tea").map);
    expect(result.added).toEqual(["// self-service entry point"]);
    expect(result.removed).toContain(
      "component Cup of Tea [0.79, 0.61] // self-service entry point",
    );
  });

  it("removes a link without touching its endpoints", () => {
    const result = edit(HANDWRITTEN, (map) => ({
      ...map,
      edges: map.edges.filter((edge) => edge.to !== MapEdit.of(map).element("Power").id),
    }));
    expect(result).toMatchObject({ removed: ["Kettle -> Power"], added: [] });
  });

  it("removes a pipeline block with its last child", () => {
    const result = edit(
      documentationMap(),
      (map) =>
        MapEdit.of(map).withoutElement("VS Code Extension").withoutElement("Browser App").map,
    );
    expect(result.removed).toEqual([
      "{",
      "  component VS Code Extension [0.374]",
      "  component Browser App [0.56]",
      "}",
      "Browser App -> Share Link",
      "Browser App -> Web Browser",
      "VS Code Extension -> VS Code",
      "Sharing & Discussing -> Browser App",
      "Visual Map Editor -> VS Code Extension",
    ]);
    expect(result.added).toEqual([]);
    expect(result.patched).toContain("pipeline Mapping Tools [0.335, 0.619] (y 0.524)\ncomponent");
  });
});

describe("patchDSL: adding", () => {
  it("inserts a component after the last component and a link after the last link", () => {
    const result = edit(HANDWRITTEN, (map) => {
      const withMilk = MapEdit.of(map).withElements(component("cmp_milk", "Milk", 0.6, 0.7));
      return withMilk.withEdges(withMilk.dependency("dep_milk", "Cup of Tea", "Milk")).map;
    });
    expect(result.removed).toEqual([]);
    expect(result.added).toEqual(["component Milk [0.6, 0.7]", "Cup of Tea -> Milk"]);
    const lines = result.patched.split("\n");
    expect(lines[lines.indexOf("component Milk [0.6, 0.7]") - 1]).toBe(
      "component Power [0.10, 0.71] (outsource)",
    );
    expect(lines[lines.indexOf("Cup of Tea -> Milk") - 1]).toBe("Kettle -> Power");
  });

  it("inserts an evolve line after the last evolve line", () => {
    const result = edit(
      HANDWRITTEN,
      (map) =>
        MapEdit.of(map).changed(
          "Tea",
          (el) => ({ ...el, movement: { targetEvolution: 0.9 } }) as MapElement,
        ).map,
    );
    expect(result).toMatchObject({ removed: [], added: ["evolve Tea 0.9"] });
    const lines = result.patched.split("\n");
    expect(lines[lines.indexOf("evolve Tea 0.9") - 1]).toBe("evolve Kettle 0.62");
  });

  it("adds a child at the end of the existing pipeline block", () => {
    const result = edit(documentationMap(), (map) => {
      const pipeline = MapEdit.of(map).element("Mapping Tools");
      const child = {
        ...component("cmp_desktop", "Desktop App", pipeline.position.visibility, 0.45),
        pipelineId: pipeline.id,
      } as MapElement;
      return MapEdit.of(map).withElements(child).map;
    });
    expect(result).toMatchObject({ removed: [], added: ["  component Desktop App [0.45]"] });
    expect(result.patched).toContain(
      "  component Browser App [0.56]\n  component Desktop App [0.45]\n}",
    );
  });

  it("moves a child that changed pipelines into the block of its new pipeline", () => {
    const text = [
      "title T",
      "// first",
      "component P [0.6, 0.5]",
      "pipeline P [0.20, 0.80]",
      "{",
      "  component A [0.30]",
      "  component B [0.70]",
      "}",
      "// second",
      "component Q [0.3, 0.5]",
      "pipeline Q [0.20, 0.80]",
      "{",
      "  component C [0.40]",
      "}",
      "",
    ].join("\n");
    const result = edit(text, (map) => {
      const target = MapEdit.of(map).element("Q");
      const pipelineQ = map.elements.find(
        (el) => el.elementType === "pipeline" && el.label === "Q",
      )!;
      return MapEdit.of(map).changed(
        "A",
        (el) =>
          ({
            ...el,
            pipelineId: pipelineQ.id,
            position: { ...el.position, visibility: target.position.visibility },
          }) as MapElement,
      ).map;
    });
    expect(result).toMatchObject({
      removed: ["  component A [0.30]"],
      added: ["  component A [0.3]"],
    });
    expect(result.patched).toContain("  component C [0.40]\n  component A [0.3]\n}");
  });

  it("writes out the range of a pipeline whose children no longer span it", () => {
    const text =
      "title T\n// kettles\npipeline K\n{\n  component K1 [0.20]\n  component K2 [0.70]\n}\n";
    const result = edit(
      text,
      (map) =>
        MapEdit.of(map).changed(
          "K1",
          (el) => ({ ...el, position: { ...el.position, evolution: 0.3 } }) as MapElement,
        ).map,
    );
    expect(result).toMatchObject({
      removed: ["pipeline K", "  component K1 [0.20]"],
      added: ["pipeline K [0.2, 0.7]", "  component K1 [0.3]"],
    });
  });

  it("opens a block under a pipeline that had none", () => {
    const result = edit(HANDWRITTEN, (map) => {
      const pipeline = map.elements.find((el) => el.elementType === "pipeline")!;
      return MapEdit.of(map).withElements({
        ...component("cmp_electric", "Electric Kettle", 0.43, 0.6),
        pipelineId: pipeline.id,
      } as MapElement).map;
    });
    expect(result.removed).toEqual([]);
    expect(result.patched).toContain(
      "pipeline Kettle [0.30, 0.65]\n{\n  component Electric Kettle [0.6]\n}\nnote Standard",
    );
  });

  it("writes a whole new map into an empty file", () => {
    const map = parseDSL(HANDWRITTEN);
    const patched = patch("", map);
    expect(patched).toBe(serializeDSL(map));
  });
});

describe("patchDSL: configuration", () => {
  it("changes the title in place", () => {
    const result = edit(HANDWRITTEN, (map) => ({
      ...map,
      config: { ...map.config, title: "Tea Shop 2" },
    }));
    expect(result).toMatchObject({ removed: ["title Tea Shop"], added: ["title Tea Shop 2"] });
  });

  it("adds a size line after the other config lines and then edits only that line", () => {
    const sized = edit(HANDWRITTEN, (map) => ({
      ...map,
      config: { ...map.config, size: { width: 1440, height: 900 } },
    }));
    expect(sized).toMatchObject({ removed: [], added: ["size [1440, 900]"] });
    expect(sized.patched).toContain("style wardley\nsize [1440, 900]\n");

    const resized = edit(sized.patched, (map) => ({
      ...map,
      config: { ...map.config, size: { width: 1760, height: 720 } },
    }));
    expect(resized).toMatchObject({ removed: ["size [1440, 900]"], added: ["size [1760, 720]"] });
  });

  it("adds a title on top when the file has none", () => {
    const text = "component A [0.5, 0.5]\n";
    const patched = patch(text, { ...parseDSL(text), config: { title: "Named" } });
    expect(patched).toBe("title Named\ncomponent A [0.5, 0.5]\n");
  });

  it("edits the evolution and y-axis labels in place", () => {
    const text = "title T\nevolution A->B->C->D\ny-axis Value\ncomponent X [0.5, 0.5]\n";
    const result = edit(text, (map) => ({
      ...map,
      config: { ...map.config, evolutionLabels: ["G", "C", "P", "U"], yAxisLabel: "Visibility" },
    }));
    expect(result).toMatchObject({
      removed: ["evolution A->B->C->D", "y-axis Value"],
      added: ["evolution G->C->P->U", "y-axis Visibility"],
    });
  });

  it("removes a size line kept as unknown text once the size is set", () => {
    const text = "title T\nsize [wide]\ncomponent X [0.5, 0.5]\n";
    const map = parseDSL(text);
    const result = lineDiff(
      text,
      patch(text, {
        ...map,
        config: { ...map.config, size: { width: 800, height: 600 } },
        rawPassthrough: [],
      }),
    );
    expect(result).toEqual({ removed: ["size [wide]"], added: ["size [800, 600]"] });
  });
});

describe("patchDSL: source layout", () => {
  it("preserves CRLF line breaks and a missing final line break", () => {
    const crlf = HANDWRITTEN.replace(/\n/g, "\r\n").replace(/\r\n$/, "");
    const map = MapEdit.of(parseDSL(crlf)).movedTo("Water", {
      visibility: 0.4,
      evolution: 0.82,
    }).map;
    const patched = patch(
      crlf,
      MapEdit.of(map).withElements(component("cmp_milk", "Milk", 0.6, 0.7)).map,
    );
    expect(patched).not.toMatch(/[^\r]\n/);
    expect(patched.endsWith("Kettle -> Power")).toBe(true);
    expect(patched).toContain("\r\ncomponent Water [0.4, 0.82]\r\n");
    expect(patched).toContain("\r\ncomponent Milk [0.6, 0.7]\r\n");
  });

  it("keeps comments, blank lines and number formatting through a series of edits", () => {
    let text = HANDWRITTEN;
    text = patch(
      text,
      MapEdit.of(parseDSL(text)).movedTo("Water", { visibility: 0.4, evolution: 0.82 }).map,
    );
    text = patch(text, MapEdit.of(parseDSL(text)).renamed("Tea", "Green Tea").map);
    text = patch(text, MapEdit.of(parseDSL(text)).withoutElement("Public").map);
    for (const kept of [
      "// Tea shop, maintained by hand",
      "// --- users",
      "/* links */",
      "component Power [0.10, 0.71] (outsource)",
      "component Hot Water [0.52, 0.80]",
    ]) {
      expect(text).toContain(kept);
    }
    expect(text.split("\n").filter((line) => line === "")).toHaveLength(5);
  });

  it("rewrites a legacy method line into the component line", () => {
    const text = "title T\ncomponent Kettle [0.4, 0.3]\nbuy Kettle\n";
    const result = edit(
      text,
      (map) =>
        MapEdit.of(map).changed(
          "Kettle",
          (el) => ({ ...el, decorators: { method: "build" } }) as MapElement,
        ).map,
    );
    expect(result).toEqual({
      patched: "title T\ncomponent Kettle [0.4, 0.3] (build)\n",
      removed: ["component Kettle [0.4, 0.3]", "buy Kettle"],
      added: ["component Kettle [0.4, 0.3] (build)"],
    });
  });
});

describe("patchDSL: safety net", () => {
  it("falls back to the canonical text when a changed line cannot be edited around its comment", () => {
    const text = "title T\ncomponent A /* first */ [0.1, 0.2]\n";
    const map = MapEdit.of(parseDSL(text)).movedTo("A", { visibility: 0.3, evolution: 0.2 }).map;
    const { text: patched, outcome } = new DslPatch(text, map).withOutcome();
    expect(outcome).toBe("serialized");
    expect(patched).toBe(serializeDSL(map));
  });

  it("rewrites every statement in place when a minimal patch would change a meaning", () => {
    // Deleting the first "X" turns the second one (read as "X 2") into "X" on a minimal patch.
    const text = "title T\n// keep me\ncomponent X [0.1, 0.1]\ncomponent X [0.2, 0.2]\n";
    const map = parseDSL(text);
    const { text: patched, outcome } = new DslPatch(
      text,
      MapEdit.of(map).withoutElement("X").map,
    ).withOutcome();
    expect(outcome).toBe("rewritten");
    expect(patched).toBe("title T\n// keep me\ncomponent X 2 [0.2, 0.2]\n");
  });

  it("never throws, whatever it is given", () => {
    const map = parseDSL(HANDWRITTEN);
    const broken = { ...map, elements: [null] } as unknown as WardleyMap;
    expect(() => patchDSL(HANDWRITTEN, broken)).not.toThrow();
    expect(patchDSL(HANDWRITTEN, broken)).toBe(HANDWRITTEN);
    expect(patchDSL(undefined as unknown as string, map)).toBe(serializeDSL(map));
    expect(patchDSL(42 as unknown as string, map)).toBe(serializeDSL(map));
  });
});

describe("patchDSL: an editor that keeps the ids of its first read", () => {
  function renameAll(map: WardleyMap, label: string, newLabel: string): WardleyMap {
    return {
      ...map,
      elements: map.elements.map((el) =>
        "label" in el && el.label === label ? ({ ...el, label: newLabel } as MapElement) : el,
      ),
    };
  }

  it.each([
    ["a component with an inline comment", "Cup of Tea"],
    ["a note", "Standard power lets kettles evolve"],
    ["an evolving component and the pipeline it anchors", "Kettle"],
  ])("keeps %s in place when it is renamed twice", (_case, label) => {
    const firstRead = parseDSL(HANDWRITTEN);
    const typo = renameAll(firstRead, label, `${label}x`);
    const afterTypo = patchDSL(HANDWRITTEN, typo, { previous: firstRead });
    expect(lineDiff(HANDWRITTEN, afterTypo).removed).toHaveLength(
      lineDiff(HANDWRITTEN, afterTypo).added.length,
    );

    const fixed = renameAll(typo, `${label}x`, label);
    const before = HANDWRITTEN.split("\n");
    const after = patchDSL(afterTypo, fixed, { previous: typo }).split("\n");
    // Same lines in the same places; only the renamed statements are rewritten (number format).
    expect(after).toHaveLength(before.length);
    after.forEach((line, index) => {
      if (line !== before[index]) expect(line).toContain(label);
    });
  });

  it("still inserts a new element that takes over a renamed name", () => {
    const firstRead = parseDSL(HANDWRITTEN);
    const renamed = MapEdit.of(firstRead).renamed("Tea", "Green Tea").map;
    const text = patchDSL(HANDWRITTEN, renamed, { previous: firstRead });
    const withNewTea = MapEdit.of(renamed).withElements(component("cmp_new", "Tea", 0.6, 0.85)).map;
    const { removed, added } = lineDiff(text, patchDSL(text, withNewTea, { previous: renamed }));
    expect(removed).toEqual([]);
    expect(added).toEqual(["component Tea [0.6, 0.85]"]);
  });
});

describe("patchDSL: a statement after the end of a block comment", () => {
  const SOURCE = `// header
title B
component A [0.5, 0.5] /* starts
still comment */ component B [0.4, 0.4]
component C [0.3, 0.3]

// footer
`;

  it.each([
    [
      "moved",
      (map: WardleyMap) => MapEdit.of(map).movedTo("B", { visibility: 0.33, evolution: 0.44 }).map,
    ],
    ["renamed", (map: WardleyMap) => MapEdit.of(map).renamed("B", "Bee").map],
  ])("rewrites only that statement when it is %s", (_case, change) => {
    const { removed, added } = edit(SOURCE, change);
    expect(removed).toEqual(["still comment */ component B [0.4, 0.4]"]);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatch(/^still comment \*\/ component (B|Bee) \[0\.\d+, 0\.\d+\]$/u);
  });

  it("keeps the end of the comment when the statement is deleted", () => {
    const { patched } = edit(SOURCE, (map) => MapEdit.of(map).withoutElement("B").map);
    expect(patched).toBe(SOURCE.replace(" component B [0.4, 0.4]", ""));
  });
});

/**
 * An unedited map must write back as exactly the text it was read from — whatever its order,
 * comments, number formatting or line breaks.
 */
function expectUnchanged(text: string): void {
  expect(patchDSL(text, parseDSL(text))).toBe(text);
}

const parserFixtures = collectParserTestFixtures();
const pluginExamples = [...collectMarkdownExamples(), ...collectMapFiles()];

describe("patchDSL without edits returns the source text verbatim", () => {
  it("finds the fixtures (guards against a silently empty suite)", () => {
    expect(parserFixtures.length).toBeGreaterThan(50);
    expect(pluginExamples.length).toBeGreaterThan(5);
  });

  it.each(parserFixtures.map((text, index) => ({ index, text })))(
    "parser test fixture #$index",
    ({ text }) => expectUnchanged(text),
  );

  it.each(pluginExamples)("plugin example $name", ({ text }) => expectUnchanged(text));

  it("the VS Code example map", () => expectUnchanged(vscodeExampleMap()));

  it("the documentation map", () => expectUnchanged(documentationMap()));

  it("every fixture with CRLF line breaks and without a final line break", () => {
    for (const text of [...parserFixtures, vscodeExampleMap()]) {
      const crlf = text.replace(/\r?\n/g, "\r\n");
      expectUnchanged(crlf);
      expectUnchanged(crlf.replace(/(\r\n)+$/, ""));
      expectUnchanged(`${text.replace(/\n+$/, "")}\n`);
    }
  });

  it("3000 generated maps full of corner cases", () => {
    const changed = Array.from({ length: 3000 }, (_, index) => generateMapText(index + 1)).filter(
      (text) => patchDSL(text, parseDSL(text)) !== text,
    );
    expect(changed.slice(0, 3)).toEqual([]);
  });
});

type Random = () => number;
type Mutation = (map: WardleyMap, random: Random, serial: number) => WardleyMap;

const pick = <T>(random: Random, list: readonly T[]): T | undefined =>
  list.length ? list[Math.floor(random() * list.length)] : undefined;
const nudge = (random: Random, value: number) =>
  Math.min(1, Math.max(0, Math.round((value + (random() - 0.5) * 0.2) * 1000) / 1000));
const NAMED = new Set(["component", "anchor", "submap", "accelerator"]);

function replaceElement(map: WardleyMap, target: MapElement, next: MapElement): WardleyMap {
  return { ...map, elements: map.elements.map((el) => (el === target ? next : el)) };
}

/** Edits the way the modeler makes them, on the map the parser read. */
const MUTATIONS: Record<string, Mutation> = {
  move(map, random) {
    const target = pick(random, map.elements);
    if (!target) return map;
    const position = {
      visibility: nudge(random, target.position.visibility),
      evolution: nudge(random, target.position.evolution),
    };
    switch (target.elementType) {
      case "pipeline": {
        const start = nudge(random, target.evolutionStart);
        return replaceElement(map, target, {
          ...target,
          evolutionStart: Math.min(start, 0.9),
          evolutionEnd: Math.max(Math.min(start, 0.9) + 0.05, target.evolutionEnd),
        });
      }
      case "annotation":
        return replaceElement(map, target, {
          ...target,
          position,
          positions: [position, ...target.positions.slice(1)],
        });
      case "drawing":
        return replaceElement(map, target, {
          ...target,
          position,
          points: [position, ...target.points.slice(1)],
        });
      default:
        return replaceElement(map, target, { ...target, position });
    }
  },
  rename(map, random, serial) {
    const target = pick(
      random,
      map.elements.filter((el) => NAMED.has(el.elementType) || el.elementType === "note"),
    );
    if (!target) return map;
    return replaceElement(map, target, { ...target, label: `${target.label} v${serial}` });
  },
  delete(map, random) {
    const target = pick(random, map.elements);
    if (!target) return map;
    const elements = map.elements
      .filter((el) => el !== target)
      .map((el): MapElement => {
        if (el.elementType === "component" && el.pipelineId === target.id) {
          const { pipelineId: _detached, ...rest } = el;
          return rest;
        }
        if (el.elementType === "pipeline") {
          return { ...el, childIds: el.childIds.filter((id) => id !== target.id) };
        }
        return el;
      });
    const edges = map.edges.filter((edge) => edge.from !== target.id && edge.to !== target.id);
    return { ...map, elements, edges };
  },
  addComponent(map, random, serial) {
    const pipeline =
      random() < 0.3
        ? pick(
            random,
            map.elements.filter((el) => el.elementType === "pipeline"),
          )
        : undefined;
    const added: MapElement = {
      id: `new_${serial}`,
      elementType: "component",
      label: `Added ${serial}`,
      position: {
        visibility: pipeline ? pipeline.position.visibility : nudge(random, 0.5),
        evolution: nudge(random, 0.5),
      },
      ...(pipeline ? { pipelineId: pipeline.id } : {}),
    };
    return { ...map, elements: [...map.elements, added] };
  },
  reparent(map, random) {
    const child = pick(
      random,
      map.elements.filter((el) => el.elementType === "component" && el.pipelineId !== undefined),
    );
    const pipeline = pick(
      random,
      map.elements.filter((el) => el.elementType === "pipeline"),
    );
    if (child?.elementType !== "component" || pipeline?.elementType !== "pipeline") return map;
    const elements = map.elements.map((el): MapElement => {
      if (el === child) {
        return {
          ...child,
          pipelineId: pipeline.id,
          position: { ...child.position, visibility: pipeline.position.visibility },
        };
      }
      if (el.elementType !== "pipeline") return el;
      const childIds = el.childIds.filter((id) => id !== child.id);
      return { ...el, childIds: el === pipeline ? [...childIds, child.id] : childIds };
    });
    return { ...map, elements };
  },
  addLink(map, random, serial) {
    const named = map.elements.filter((el) => NAMED.has(el.elementType));
    const from = pick(random, named);
    const to = pick(random, named);
    if (!from || !to) return map;
    const edge: MapEdge =
      random() < 0.7
        ? { id: `link_${serial}`, edgeType: "dependency", from: from.id, to: to.id }
        : { id: `link_${serial}`, edgeType: "flow", from: from.id, to: to.id, flowValue: "5" };
    return { ...map, edges: [...map.edges, edge] };
  },
  deleteLink(map, random) {
    const target = pick(random, map.edges);
    return target ? { ...map, edges: map.edges.filter((edge) => edge !== target) } : map;
  },
  evolve(map, random) {
    const target = pick(
      random,
      map.elements.filter((el) => el.elementType === "component"),
    );
    if (target?.elementType !== "component") return map;
    const { movement: _replaced, ...rest } = target;
    const next: MapElement =
      random() < 0.4 && target.movement
        ? rest
        : { ...rest, movement: { targetEvolution: nudge(random, 0.8) } };
    return replaceElement(map, target, next);
  },
  decorate(map, random) {
    const target = pick(
      random,
      map.elements.filter((el) => el.elementType === "component"),
    );
    if (target?.elementType !== "component") return map;
    const method = pick(random, ["build", "buy", "outsource"] as const);
    return replaceElement(map, target, {
      ...target,
      decorators: { ...target.decorators, inertia: random() < 0.5, ...(method ? { method } : {}) },
    });
  },
  configure(map, random, serial) {
    const config = { ...map.config };
    const choice = random();
    if (choice < 0.3) return { ...map, config: { ...config, title: `Title ${serial}` } };
    if (choice < 0.6) {
      return { ...map, config: { ...config, size: { width: 800 + serial, height: 600 } } };
    }
    if (choice < 0.8) {
      return { ...map, config: { ...config, evolutionLabels: ["A", "B", "C", `D${serial}`] } };
    }
    return { ...map, config: { ...config, yAxisLabel: `Value ${serial}` } };
  },
};

const MUTATION_NAMES = Object.keys(MUTATIONS);

function mutate(map: WardleyMap, random: Random, count: number, serial: number): WardleyMap {
  let mutated = map;
  for (let step = 0; step < count; step++) {
    mutated = MUTATIONS[pick(random, MUTATION_NAMES)!]!(mutated, random, serial * 10 + step);
  }
  return mutated;
}

interface Run {
  readonly outcome: PatchOutcome;
  readonly meaningMatches: boolean;
  readonly text: string;
  readonly patched: string;
}

function run(
  text: string,
  random: Random,
  serial: number,
  edits = 1 + Math.floor(random() * 3),
): Run {
  const mutated = mutate(parseDSL(text), random, edits, serial);
  const { text: patched, outcome } = new DslPatch(text, mutated).withOutcome();
  return {
    outcome,
    meaningMatches:
      JSON.stringify(meaningOf(patched)) === JSON.stringify(meaningOf(serializeDSL(mutated))),
    text,
    patched,
  };
}

const wellFormedMaps = [
  ...collectMarkdownExamples().map((example) => example.text),
  ...collectMapFiles().map((example) => example.text),
  vscodeExampleMap(),
  documentationMap(),
];

describe("patchDSL under random edits (seeded)", () => {
  it("always means exactly what serializeDSL would write, on corner-case maps", () => {
    const random = seededRandom(7);
    const texts = [
      ...collectParserTestFixtures(),
      ...Array.from({ length: 1500 }, (_, index) => generateMapText(index + 1)),
    ];
    const mismatches = texts
      .map((text, index) => run(text, random, index))
      .filter((result) => !result.meaningMatches);
    expect(mismatches.slice(0, 3)).toEqual([]);
  });

  it("patches well-formed maps in place without falling back to a full rewrite", () => {
    const random = seededRandom(11);
    const results = wellFormedMaps.flatMap((text, mapIndex) =>
      Array.from({ length: 40 }, (_, index) => run(text, random, mapIndex * 100 + index)),
    );
    expect(results.filter((result) => !result.meaningMatches).slice(0, 3)).toEqual([]);
    const fallbacks = results.filter((result) => result.outcome === "serialized");
    expect(fallbacks.slice(0, 3)).toEqual([]);
    const minimal = results.filter((result) => result.outcome === "patched").length;
    expect(minimal / results.length).toBeGreaterThan(0.9);
  });

  it("keeps every comment and blank line of a well-formed map through single edits", () => {
    const random = seededRandom(23);
    for (const [mapIndex, text] of wellFormedMaps.entries()) {
      const commented = `// header\n\n${text.replace(/\n(?=component)/, "\n\n// section\n")}`;
      for (let index = 0; index < 20; index++) {
        const result = run(commented, random, mapIndex * 100 + index, 1);
        if (result.outcome !== "patched") continue;
        const { removed } = lineDiff(commented, result.patched);
        expect(removed.filter((line) => line.trim() === "" || line.startsWith("//"))).toEqual([]);
      }
    }
  });
});
