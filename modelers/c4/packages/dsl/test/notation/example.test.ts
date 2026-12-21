import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { C4Document, parseWorkspace } from "../../src/index.js";
import {
  C4Workspace,
  C4_COLOUR_STYLES,
  defaultSize,
  resolveElementStyle,
  type Box,
} from "@miragon/c4-schema-model";
import { c4Notation } from "../../src/notation/index.js";

const EXAMPLE = c4Notation.exampleText;
const FILE = readFileSync(new URL("../../../../example/bookshop.c4", import.meta.url), "utf8");
const parse = parseWorkspace(EXAMPLE);
const { workspace } = parse;

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe("the example (SPEC 8.1)", () => {
  it("is example/bookshop.c4 byte for byte, the file both apps ship", () => {
    expect(EXAMPLE).toBe(FILE);
  });

  it("opens without an error or a warning", () => {
    expect(parse.ok).toBe(true);
    expect(parse.diagnostics.filter((diagnostic) => diagnostic.severity !== "info")).toEqual([]);
  });

  it("is the Bookshop: Customer, its containers and components, and two existing systems", () => {
    expect(workspace.name).toBe("Bookshop");
    const names = (kind: string) =>
      workspace.elements.filter((element) => element.kind === kind).map((element) => element.name);
    expect(names("person")).toEqual(["Customer"]);
    expect(names("softwareSystem")).toEqual(["Bookshop", "Payment Provider", "E-mail System"]);
    expect(names("container")).toEqual(["Web App", "API", "Database"]);
    expect(names("component")).toEqual(["Catalogue", "Orders", "Notifications"]);
  });

  it("has a view of every editable type, opening on the landscape", () => {
    const catalog = C4Workspace.of(workspace).catalog();
    const written = catalog.list().filter((entry) => entry.state === "written");
    expect(written.map((entry) => [entry.type, entry.editable])).toEqual([
      ["systemLandscape", true],
      ["systemContext", true],
      ["container", true],
      ["component", true],
      ["dynamic", false],
      ["deployment", false],
    ]);
    expect(catalog.defaultView().key).toBe("SystemLandscape");
    expect(EXAMPLE).toMatch(/^ {8}deploymentEnvironment "Live" \{$/m);
  });

  it("stores a box for every element of every editable view, and no two boxes overlap", () => {
    for (const view of workspace.views.filter((definition) => definition.editable)) {
      const entry = C4Workspace.of(workspace).catalog().resolve(view.key);
      if (!entry) throw new Error(`no catalog entry for ${view.key}`);
      const members = C4Workspace.of(workspace).members(entry).elements;
      expect([...view.layout.elements.keys()].sort()).toEqual([...members].sort());
      expect(view.layout.unmatched).toEqual([]);
      expect(view.layout.malformed).toEqual([]);
      const boxes = members.map((id) => {
        const element = workspace.elements.find((candidate) => candidate.id === id);
        const stored = view.layout.elements.get(id);
        if (!element || !stored) throw new Error(`${id} has no element or box`);
        return {
          x: stored.x,
          y: stored.y,
          ...defaultSize(resolveElementStyle(element, workspace.styles).shape),
        };
      });
      boxes.forEach((box, index) => {
        for (const other of boxes.slice(index + 1)) expect(overlaps(box, other)).toBe(false);
      });
    }
  });

  it("ships the C4 colours, so Apply C4 colours changes nothing", () => {
    for (const colours of C4_COLOUR_STYLES) {
      const style = workspace.styles.elements.find((candidate) => candidate.tag === colours.tag);
      expect(style).toMatchObject({
        background: colours.background.toLowerCase(),
        color: colours.color.toLowerCase(),
        stroke: colours.stroke.toLowerCase(),
      });
    }
    const outcome = C4Document.of(parse).applyEdit(
      { type: "applyC4Colours" },
      {
        view: "SystemLandscape",
        boxes: new Map(),
        vertices: new Map(),
        fresh: new Set(),
        identifiers: "readable",
        random: () => "0000",
      },
    );
    expect(outcome.ok && outcome.text).toBe(EXAMPLE);
  });
});

describe("the new workspace", () => {
  it("is the skeleton the web app starts from, with nothing to report", () => {
    expect(c4Notation.newModelText("")).toBe(c4Notation.newModelText(""));
    const result = parseWorkspace(c4Notation.newModelText(""));
    expect(result.ok).toBe(true);
    expect(result.diagnostics).toEqual([]);
  });

  it("shows the implicit landscape", () => {
    const { workspace } = parseWorkspace(c4Notation.newModelText(""));
    expect(C4Workspace.of(workspace).catalog().defaultView()).toMatchObject({
      key: "SystemLandscape",
      state: "implicit",
    });
  });

  // As every modeler of the suite shows its notation's colours from the start.
  it("carries the colours of Apply C4 colours and no element", () => {
    const { workspace } = parseWorkspace(c4Notation.newModelText(""));
    expect(workspace.elements).toEqual([]);
    expect(
      workspace.styles.elements.map(({ tag, background, color, stroke }) => ({
        tag,
        background,
        color,
        stroke,
      })),
    ).toEqual(
      C4_COLOUR_STYLES.map(({ tag, background, color, stroke }) => ({
        tag,
        background: background.toLowerCase(),
        color: color.toLowerCase(),
        stroke: stroke.toLowerCase(),
      })),
    );
  });
});

const isProblem = (diagnostic: { severity: string }) => diagnostic.severity !== "info";

describe("Insert example", () => {
  /** The example's workspace block without its header line and closing brace. */
  const EXAMPLE_BODY = EXAMPLE.slice(EXAMPLE.indexOf("\n") + 1, EXAMPLE.lastIndexOf("}"));

  it.each([
    ["a blank file", ""],
    ["a file of blank lines", "\n  \n"],
    ["the skeleton of New Empty C4 Diagram", c4Notation.newModelText("")],
    ["a skeleton without a views block", "workspace {\n    model {\n    }\n}\n"],
  ])("turns %s into the example", (_name, text) => {
    expect(c4Notation.withExampleInserted(text)).toBe(EXAMPLE);
  });

  it("writes the example with the file's line breaks", () => {
    const crlf = (text: string) => text.replace(/\n/g, "\r\n");
    expect(c4Notation.withExampleInserted(crlf(c4Notation.newModelText("")))).toBe(crlf(EXAMPLE));
  });

  // Guide §13.5: what the file already holds stays, so Insert example needs no confirmation.
  it.each([
    ["in its header", 'workspace "Shop" "Sells things." {\n    model {\n    }\n}\n', ""],
    ["as statements", 'workspace {\n    name "Shop"\n    model {\n    }\n}\n', '    name "Shop"\n'],
  ])("keeps the workspace's own name %s", (_name, text, statements) => {
    const head = text.slice(0, text.indexOf("\n") + 1);
    const inserted = c4Notation.withExampleInserted(text);

    expect(inserted).toBe(`${head}${statements}${EXAMPLE_BODY}}\n`);
    expect(parseWorkspace(inserted).workspace.name).toBe("Shop");
    expect(parseWorkspace(inserted).diagnostics.filter(isProblem)).toEqual([]);
  });

  it("keeps the comments inside the skeleton, in the blocks they were in", () => {
    const text =
      "workspace {\n    // The shop\n    model {\n        // People first\n    }\n    views {\n        /* Landscape first */\n    }\n}\n";
    const inserted = c4Notation.withExampleInserted(text);
    const lines = inserted.split("\n");

    expect(lines.slice(0, 2)).toEqual([EXAMPLE.split("\n")[0], "    // The shop"]);
    expect(lines[lines.indexOf("    model {") + 1]).toBe("        // People first");
    expect(lines[lines.indexOf("    views {") + 1]).toBe("        /* Landscape first */");
    expect(inserted.replace(/^ *(\/\/|\/\*).*\n/gm, "")).toBe(EXAMPLE);
  });

  it("indents the example as the file is indented", () => {
    const inTabs = (text: string) =>
      text.replace(/^(?: {4})+/gm, (indent) => "\t".repeat(indent.length / 4));
    const inserted = c4Notation.withExampleInserted("workspace {\n\tmodel {\n\t}\n}\n");

    expect(inserted).toBe(inTabs(EXAMPLE));
    expect(parseWorkspace(inserted).ok).toBe(true);
    expect(c4Notation.withExampleInserted(inTabs(c4Notation.newModelText("")))).toBe(
      inTabs(EXAMPLE),
    );
  });

  it("keeps a comment of the new skeleton's views block, beside its colours", () => {
    const text = c4Notation
      .newModelText("")
      .replace("    views {\n", "    views {\n        // Views first\n");
    const inserted = c4Notation.withExampleInserted(text);
    const lines = inserted.split("\n");

    expect(lines[lines.indexOf("    views {") + 1]).toBe("        // Views first");
    expect(inserted.replace(/^ *\/\/.*\n/gm, "")).toBe(EXAMPLE);
  });

  it("keeps the comments around the skeleton", () => {
    const text = `// The shop's architecture\n\n${c4Notation.newModelText("")}// The end\n`;
    expect(c4Notation.withExampleInserted(text)).toBe(
      `// The shop's architecture\n\n${EXAMPLE}// The end\n`,
    );
  });

  it("puts the example after a file of comments", () => {
    expect(c4Notation.withExampleInserted("// to do\n")).toBe(`// to do\n${EXAMPLE}`);
  });

  it.each([
    ["an element", 'workspace {\n    model {\n        a = person "A"\n    }\n}\n'],
    [
      "a view",
      "workspace {\n    model {\n    }\n    views {\n        systemLandscape {\n        }\n    }\n}\n",
    ],
    [
      "styles",
      'workspace {\n    views {\n        styles {\n            element "Person" {\n            }\n        }\n    }\n}\n',
    ],
    [
      "the new skeleton's colours and a style of its own",
      c4Notation
        .newModelText("")
        .replace(
          "        styles {\n",
          '        styles {\n            element "Database" {\n                shape cylinder\n            }\n',
        ),
    ],
    [
      "a comment inside the new skeleton's colours",
      c4Notation
        .newModelText("")
        .replace("        styles {\n", "        styles {\n            // Ours\n"),
    ],
    ["a directive", "workspace {\n    !identifiers hierarchical\n    model {\n    }\n}\n"],
    ["a parent workspace", "workspace extends base.dsl {\n}\n"],
    ["an unclosed block", "workspace {\n    model {\n"],
    ["a second statement", "!const A b\nworkspace {\n}\n"],
  ])("leaves a workspace with %s alone", (_name, text) => {
    expect(c4Notation.withExampleInserted(text)).toBe(text);
  });
});
