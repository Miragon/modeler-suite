import { describe, expect, it } from "vitest";
import { AppearanceCheck } from "./appearance-check.js";
import type { AppearanceFacts, ModeFacts } from "./facts.js";

const LIGHT_ROLES = {
  "--cd-ui-grund": "#F7F7F7",
  "--cd-ui-text": "#1D1D1D",
  "--cd-ui-flaeche-hoch": "#FFFFFF",
  "--cd-ui-linie": "#E0E0E0",
};

function part(
  name: string,
  colorScheme = "light",
  roles: Record<string, string> = LIGHT_ROLES,
): ModeFacts {
  return { name, description: name, colorScheme, roles: { ...roles } };
}

function appearance(overrides: Partial<AppearanceFacts> = {}): AppearanceFacts {
  return {
    documentClasses: ["cd-shell-document"],
    themed: [
      {
        description: "html",
        isDocument: true,
        relation: "ancestor",
        theme: "light",
        kontrast: "hoch",
      },
    ],
    parts: ["root", "canvas", "menu", "palette", "zoom", "dropdown", "tooltip"].map((name) =>
      part(name),
    ),
    ...overrides,
  };
}

describe("AppearanceCheck.verdict", () => {
  const darkHigh = { theme: "dark", kontrast: "hoch" } as const;

  it("accepts a light-only modeler that stays light with high contrast", () => {
    expect(
      new AppearanceCheck({
        facts: appearance(),
        host: "ide",
        requested: darkHigh,
        themes: ["light"],
      }).verdict(),
    ).toEqual({
      problems: [],
    });
  });

  it("reports a dark subtree as half-dark", () => {
    const facts = appearance();
    facts.themed.push({
      description: 'div[data-chrome="zoom"]',
      isDocument: false,
      relation: "descendant",
      theme: "dark",
      kontrast: null,
    });
    facts.parts[4] = part("zoom", "dark", { ...LIGHT_ROLES, "--cd-ui-text": "#FFFFFF" });
    expect(
      new AppearanceCheck({ facts, host: "ide", requested: darkHigh, themes: ["light"] }).verdict()
        .problems,
    ).toEqual([
      'div[data-chrome="zoom"] carries data-cd-theme="dark": a second mode inside the modeler is half-dark (guide §13.5)',
      'zoom: color-scheme is "dark" (requested dark + hoch, expected light + hoch)',
      'zoom: --cd-ui-text resolves to "#FFFFFF", the root to "#1D1D1D" (half-dark)',
    ]);
  });

  it("keeps the attributes on <html> alone in an own document", () => {
    const facts = appearance();
    facts.themed.push({
      description: "div.cd-shell",
      isDocument: false,
      relation: "self",
      theme: "light",
      kontrast: "hoch",
    });
    expect(
      new AppearanceCheck({ facts, host: "ide", requested: darkHigh, themes: ["light"] }).verdict()
        .problems,
    ).toEqual([
      'div.cd-shell repeats data-cd-theme="light" data-cd-kontrast="hoch": in an own document the attributes stand only on <html> (guide §13.5)',
    ]);
  });

  it("wants the attributes on <html> in an own document, always", () => {
    const facts = appearance({
      themed: [],
      parts: appearance().parts.map((entry) => ({ ...entry, colorScheme: "normal" })),
    });
    expect(
      new AppearanceCheck({
        facts,
        host: "ide",
        requested: { theme: "dark" },
        themes: ["light"],
      }).verdict().problems,
    ).toEqual([
      '<html> has no data-cd-theme (requested dark, expected light); the host always writes it, also "light" (guide §13.3)',
    ]);
    const wrong = appearance({
      themed: [
        {
          description: "html",
          isDocument: true,
          relation: "ancestor",
          theme: "dark",
          kontrast: null,
        },
      ],
    });
    expect(
      new AppearanceCheck({
        facts: wrong,
        host: "web",
        requested: darkHigh,
        themes: ["light"],
      }).verdict().problems,
    ).toEqual([
      'html has data-cd-theme="dark" (requested dark + hoch, expected light + hoch)',
      "html has no data-cd-kontrast (requested dark + hoch, expected light + hoch)",
    ]);
  });

  it("reports the own-document class in the wrong host", () => {
    expect(
      new AppearanceCheck({
        facts: appearance({ documentClasses: [] }),
        host: "ide",
        requested: darkHigh,
        themes: ["light"],
      }).verdict().problems,
    ).toEqual([
      "<html> lacks cd-shell-document in an own document (the reset of the webview's host styles)",
    ]);
    const embedded = appearance({
      themed: [
        {
          description: "html",
          isDocument: true,
          relation: "ancestor",
          theme: "dark",
          kontrast: "hoch",
        },
        {
          description: "div.cd-shell",
          isDocument: false,
          relation: "self",
          theme: "light",
          kontrast: "hoch",
        },
      ],
    });
    expect(
      new AppearanceCheck({
        facts: embedded,
        host: "embedded",
        requested: darkHigh,
        themes: ["light"],
      }).verdict().problems,
    ).toEqual([
      "<html> of a foreign page carries cd-shell-document: the own-document reset restyles the host page",
    ]);
  });

  it("wants an embedded root to carry its own mode: without, it takes a dark page's", () => {
    const facts = appearance({
      documentClasses: [],
      themed: [
        {
          description: "html",
          isDocument: true,
          relation: "ancestor",
          theme: "dark",
          kontrast: null,
        },
      ],
      parts: appearance().parts.map((entry) => ({ ...entry, colorScheme: "dark" })),
    });
    expect(
      new AppearanceCheck({
        facts,
        host: "embedded",
        requested: { theme: "dark" },
        themes: ["light"],
      }).verdict().problems,
    ).toEqual([
      "the embedded root has no data-cd-theme (host page dark, expected light): it takes the host page's mode instead of its own (guide §13.3)",
      'root: color-scheme is "dark" (host page dark, expected light)',
      'canvas: color-scheme is "dark" (host page dark, expected light)',
      'menu: color-scheme is "dark" (host page dark, expected light)',
      'palette: color-scheme is "dark" (host page dark, expected light)',
      'zoom: color-scheme is "dark" (host page dark, expected light)',
      'dropdown: color-scheme is "dark" (host page dark, expected light)',
      'tooltip: color-scheme is "dark" (host page dark, expected light)',
    ]);
  });

  it("keeps an embedded root in its first mode under a dark page and takes the page's contrast over", () => {
    const root = (kontrast: string | null) => ({
      description: "div.cd-shell",
      isDocument: false,
      relation: "self" as const,
      theme: "light",
      kontrast,
    });
    const page = (kontrast: string | null) => ({
      description: "html",
      isDocument: true,
      relation: "ancestor" as const,
      theme: "dark",
      kontrast,
    });
    const embedded = (themed: AppearanceFacts["themed"]) =>
      appearance({ documentClasses: [], themed });
    expect(
      new AppearanceCheck({
        facts: embedded([page("hoch"), root("hoch")]),
        host: "embedded",
        requested: darkHigh,
        themes: ["light"],
      }).verdict(),
    ).toEqual({
      problems: [],
    });
    expect(
      new AppearanceCheck({
        facts: embedded([page("hoch"), root("hoch")]),
        host: "embedded",
        requested: darkHigh,
        themes: ["light", "dark"],
      }).verdict(),
    ).toEqual({ problems: [] });
    expect(
      new AppearanceCheck({
        facts: embedded([page("hoch"), root(null)]),
        host: "embedded",
        requested: darkHigh,
        themes: ["light"],
      }).verdict().problems,
    ).toEqual([
      "div.cd-shell has no data-cd-kontrast (host page dark + hoch, expected light + hoch)",
    ]);
    expect(
      new AppearanceCheck({
        facts: embedded([page(null), root("hoch")]),
        host: "embedded",
        requested: { theme: "dark" },
        themes: ["light"],
      }).verdict().problems,
    ).toEqual(['div.cd-shell has data-cd-kontrast="hoch" (host page dark, expected light)']);
  });

  it("requires the dropdown and tooltip to have been checked and the tokens to be loaded", () => {
    const facts = appearance({
      parts: [
        part("root", "light", { "--cd-ui-text": "" }),
        part("zoom", "light", { "--cd-ui-text": "" }),
      ],
    });
    expect(
      new AppearanceCheck({ facts, host: "ide", requested: darkHigh, themes: ["light"] }).verdict()
        .problems,
    ).toEqual([
      "--cd-ui-text is empty at the shell root: the vendored cd-tokens.generated.css is not loaded",
      "dropdown: not visible when the kit opened it, so its mode was not checked",
      "tooltip: not visible when the kit opened it, so its mode was not checked",
    ]);
  });

  it("expects dark everywhere from a modeler that can show it", () => {
    const facts = appearance({
      themed: [
        {
          description: "html",
          isDocument: true,
          relation: "ancestor",
          theme: "dark",
          kontrast: null,
        },
      ],
      parts: appearance().parts.map((entry) => ({ ...entry, colorScheme: "dark" })),
    });
    expect(
      new AppearanceCheck({
        facts,
        host: "ide",
        requested: { theme: "dark" },
        themes: ["light", "dark"],
      }).verdict(),
    ).toEqual({
      problems: [],
    });
  });
});

describe("AppearanceCheck.verdict in the web app's mode (guide §13.3)", () => {
  it("judges the carrier of a dark-capable app on system by the page's effective mode", () => {
    const facts = appearance({
      themed: [
        {
          description: "html",
          isDocument: true,
          relation: "ancestor",
          theme: "system",
          kontrast: null,
        },
      ],
      parts: ["root", "canvas", "menu", "palette", "zoom", "dropdown", "tooltip"].map((name) =>
        part(name, "dark"),
      ),
    });
    expect(
      new AppearanceCheck({
        facts,
        host: "web",
        requested: { theme: "dark" },
        themes: ["light", "dark"],
        webChoice: "system",
      }).verdict().problems,
    ).toEqual([]);
    const light = appearance({
      themed: [
        {
          description: "html",
          isDocument: true,
          relation: "ancestor",
          theme: "system",
          kontrast: null,
        },
      ],
    });
    expect(
      new AppearanceCheck({
        facts: light,
        host: "web",
        requested: { theme: "dark" },
        themes: ["light", "dark"],
        webChoice: "system",
      }).verdict().problems,
    ).toEqual(
      ["root", "canvas", "menu", "palette", "zoom", "dropdown", "tooltip"].map(
        (name) => `${name}: color-scheme is "light" (requested dark, expected system showing dark)`,
      ),
    );
  });
});
