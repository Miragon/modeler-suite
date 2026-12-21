import { describe, expect, it } from "vitest";
import { ZoomShortcuts } from "./checks.js";
import type { AriaFacts } from "./facts.js";
import type { ElementFacts } from "./page-tools.js";
import { MIRAGON_DATENSCHUTZ, MIRAGON_HOME, MIRAGON_IMPRESSUM } from "./web-checks.js";
import { AriaChecks } from "./aria-checks.js";

function element(tag: string, attributes: Record<string, string> = {}, text = ""): ElementFacts {
  return { tag, description: tag, attributes, text, visible: true, disabled: false };
}

function conformingAria(): AriaFacts {
  const shortcuts = new ZoomShortcuts("mac").expected();
  return {
    platform: "mac",
    documentLang: "en",
    rootLang: null,
    trigger: element("button", {
      "data-chrome": "menu",
      "aria-label": "Menu",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": "cd-shell-menu-1",
    }),
    controlled: element("div", { id: "cd-shell-menu-1", role: "menu", "aria-label": "Menu" }),
    palette: element("div", { "data-chrome": "palette" }),
    toolbar: element("div", { role: "toolbar", "aria-label": "Tools" }),
    canvas: element("svg", { tabindex: "0", role: "application", "aria-label": "Diagram" }),
    entries: [
      {
        ...element("div", {
          "data-action": "lasso-tool",
          role: "button",
          "aria-label": "Lasso",
          tabindex: "0",
          "aria-pressed": "false",
        }),
        group: "tools",
      },
      {
        ...element("div", {
          "data-action": "hand-tool",
          role: "button",
          "aria-label": "Hand",
          tabindex: "-1",
          "aria-pressed": "true",
        }),
        group: "tools",
      },
      {
        ...element("div", {
          "data-action": "create.box",
          role: "button",
          "aria-label": "Box",
          tabindex: "-1",
        }),
        group: "shapes",
      },
    ],
    zoom: element("div", { "data-chrome": "zoom", role: "group", "aria-label": "Zoom" }),
    zoomButtons: {
      out: element("button", { "aria-label": "Zoom out", "aria-keyshortcuts": shortcuts.out }),
      actual: element(
        "button",
        { "aria-label": "Zoom to 100% (now 86%)", "aria-keyshortcuts": shortcuts.actual },
        "86%",
      ),
      in: element("button", { "aria-label": "Zoom in", "aria-keyshortcuts": shortcuts.in }),
      fit: element("button", { "aria-label": "Fit to view", "aria-keyshortcuts": shortcuts.fit }),
    },
    order: ["menu", "palette", "canvas", "status", "problems", "zoom"],
    positiveTabindex: [],
    titled: [],
    problems: null,
    status: null,
    legend: null,
    legendTitle: null,
    legendClose: null,
    inspector: null,
    primary: null,
    primaryCollapsed: false,
    legal: null,
    legalLinks: [],
    problemsControlled: null,
  };
}

describe("AriaChecks.problems", () => {
  it("accepts the conforming chrome", () => {
    expect(AriaChecks.of(conformingAria()).problems("ide")).toEqual([]);
  });

  it("accepts a German readout whose label carries a no-break space", () => {
    const facts = conformingAria();
    facts.zoomButtons.actual = element(
      "button",
      { "aria-label": "Auf 100 % zoomen (jetzt 86 %)", "aria-keyshortcuts": "Meta+0" },
      "86 %",
    );
    expect(AriaChecks.of(facts).problems("ide")).toEqual([]);
  });

  it("checks the menu trigger", () => {
    const facts = conformingAria();
    facts.trigger!.attributes["aria-haspopup"] = "true";
    facts.trigger!.attributes["aria-expanded"] = "true";
    facts.controlled = element("div", { id: "cd-shell-menu-1" });
    expect(AriaChecks.of(facts).problems("ide")).toEqual([
      'menu: aria-haspopup is "true", expected "menu"',
      'menu: aria-expanded is "true" while closed, expected "false"',
      'menu: aria-controls names a div with role "", expected "menu"',
    ]);
  });

  it("checks the palette toolbar and its roving tabindex", () => {
    const facts = conformingAria();
    facts.toolbar = element("div", { class: "djs-palette-entries" });
    facts.entries[2]!.attributes.tabindex = "0";
    delete facts.entries[0]!.attributes["aria-pressed"];
    expect(AriaChecks.of(facts).problems("ide")).toEqual([
      'palette: .djs-palette-entries has no role="toolbar"',
      'palette: 2 entries with tabindex="0", expected exactly one (roving tabindex)',
      'palette: tool "lasso-tool" has no aria-pressed',
    ]);
  });

  it("checks the zoom panel's shortcuts, readout and disabled state", () => {
    const facts = conformingAria();
    facts.zoomButtons.in!.attributes["aria-keyshortcuts"] = "Control+= Control+Plus";
    facts.zoomButtons.out!.disabled = true;
    facts.zoomButtons.actual!.attributes["aria-label"] = "Zoom to 100%";
    expect(AriaChecks.of(facts).problems("ide")).toEqual([
      'zoom: [data-zoom="out"] is natively disabled; aria-disabled keeps the focus (guide §5.8)',
      'zoom: [data-zoom="in"] aria-keyshortcuts is "Control+= Control+Plus", expected "Meta+= Meta+Plus" (mac)',
      'zoom: the readout\'s aria-label "Zoom to 100%" does not name the current zoom "86%"',
    ]);
  });

  it("checks DOM order, positive tabindex and native titles", () => {
    const facts = conformingAria();
    facts.order = ["menu", "canvas", "palette", "status", "problems", "zoom"];
    facts.positiveTabindex = ['button[data-chrome="menu"] (tabindex="2")'];
    facts.titled = ['div[data-chrome="zoom"]'];
    expect(AriaChecks.of(facts).problems("ide")).toEqual([
      "DOM order is menu, canvas, palette, status, problems, zoom; expected menu, palette, canvas, status, problems, zoom (guide §5.14)",
      'positive tabindex on button[data-chrome="menu"] (tabindex="2") (guide §5.14)',
      'div[data-chrome="zoom"] has a native title; the chrome tooltip replaces it (guide §5.6)',
    ]);
  });

  it("wants the tool's lang on an embedded root", () => {
    expect(AriaChecks.of(conformingAria()).problems("embedded")).toEqual([
      "root: an embedded shell root carries the tool's lang itself (guide §2, §12)",
    ]);
    expect(AriaChecks.of({ ...conformingAria(), rootLang: "en" }).problems("embedded")).toEqual([]);
  });

  it("wants a name on the focusable canvas", () => {
    const facts = conformingAria();
    facts.canvas = element("svg", { tabindex: "0" });
    expect(AriaChecks.of(facts).problems("ide")).toEqual([
      'canvas: the focusable <svg> has no accessible name (WCAG 4.1.2); shellModule names it role="application" with messages.canvas',
    ]);
    facts.canvas = element("svg", { tabindex: "0", "aria-labelledby": "board-title" });
    expect(AriaChecks.of(facts).problems("ide")).toEqual([]);
  });
});

describe("AriaChecks.optionalIslandProblems", () => {
  it("checks pill, status box, legend and inspector once shown", () => {
    const facts: AriaFacts = {
      ...conformingAria(),
      problems: element("button", { "aria-label": "2 problems, 1 error" }, "2 problems"),
      status: element("div", { role: "alert", "data-severity": "danger" }, "Invalid"),
      legend: element("section", { "aria-labelledby": "cd-shell-legend-title-1" }),
      legendTitle: "Legend",
      legendClose: element("button", { "aria-label": "Close legend" }),
      inspector: element("aside", { "aria-label": "Properties" }),
    };
    const all = new Set(["problems", "status", "legend", "inspector"]);
    expect(AriaChecks.of(facts).optionalIslandProblems(all)).toEqual([]);

    const broken: AriaFacts = {
      ...facts,
      problems: element("div", { "aria-label": "Problems" }, "2 problems"),
      status: element("div", { role: "status", "data-severity": "danger" }),
      legendTitle: null,
      inspector: element("div", {}),
    };
    expect(AriaChecks.of(broken).optionalIslandProblems(all)).toEqual([
      "problems: the pill is a <div>, expected a <button>",
      'problems: the aria-label "Problems" does not contain the visible text "2 problems"',
      'status: role is "status" for data-severity="danger", expected "alert"',
      "legend: the card is not labelled by its title (aria-labelledby)",
      "inspector: a <div>, expected an <aside>",
      "inspector: the <aside> has no aria-label",
    ]);
  });

  it('expects role="status" for a warning and reports islands a hook did not show', () => {
    const facts: AriaFacts = {
      ...conformingAria(),
      status: element("div", { role: "status", "data-severity": "warning" }),
      inspector: { ...element("aside", { "aria-label": "Properties" }), visible: false },
    };
    expect(AriaChecks.of(facts).optionalIslandProblems(new Set(["status", "inspector"]))).toEqual([
      "inspector: the inspector is not visible after show.inspector",
    ]);
  });
});

describe("ARIA of the web column", () => {
  const legalLinks = (): AriaFacts["legalLinks"] => [
    {
      text: "© 2026 Miragon GmbH",
      href: MIRAGON_HOME,
      lang: null,
      target: "_blank",
      rel: "noopener noreferrer",
    },
    {
      text: "Impressum",
      href: MIRAGON_IMPRESSUM,
      lang: "de",
      target: "_blank",
      rel: "noopener noreferrer",
    },
    {
      text: "Datenschutz",
      href: MIRAGON_DATENSCHUTZ,
      lang: "de",
      target: "_blank",
      rel: "noopener noreferrer",
    },
    {
      text: "GitHub",
      href: "https://github.com/Miragon",
      lang: null,
      target: "_blank",
      rel: "noopener noreferrer",
    },
  ];
  const webAria = (): AriaFacts => ({
    ...conformingAria(),
    order: ["menu", "primary", "palette", "canvas", "legal", "zoom", "toasts"],
    primary: element("button", { "data-chrome": "primary", "aria-label": "Share" }, "Share"),
    legal: element("nav", { "data-chrome": "legal", "aria-label": "Legal" }),
    legalLinks: legalLinks(),
  });

  it("accepts the web app's primary action and legal line", () => {
    expect(AriaChecks.of(webAria()).problems("web")).toEqual([]);
  });

  it("names the primary action with its visible label, also collapsed", () => {
    const facts = webAria();
    facts.primary = element("div", { "aria-label": "Copy" }, "Share");
    expect(AriaChecks.of(facts).primaryProblems("web")).toEqual([
      "primary: a <div>, expected a <button>",
      'primary: the aria-label "Copy" does not contain the visible label "Share" (WCAG 2.5.3)',
    ]);
    facts.primary = element("button", {}, "");
    expect(AriaChecks.of(facts).primaryProblems("web")).toEqual([
      "primary: no aria-label; it names the action also while the label is collapsed (guide §5.15)",
    ]);
    facts.primary = { ...element("button", { "aria-label": "Share" }, "Share"), disabled: true };
    expect(AriaChecks.of(facts).primaryProblems("web")).toEqual([
      "primary: natively disabled; a disabled primary action keeps the focus with aria-disabled (guide §8)",
    ]);
    expect(
      AriaChecks.of({
        ...webAria(),
        primaryCollapsed: true,
        primary: element("button", { "aria-label": "Share" }, "Teilen"),
      }).primaryProblems("web"),
    ).toEqual([]);
    expect(AriaChecks.of(facts).primaryProblems("ide")).toEqual([]);
  });

  it("wants a labelled <nav>, Impressum and Datenschutz in German and safe new tabs", () => {
    const facts = webAria();
    facts.legal = element("div", {});
    facts.legalLinks = legalLinks().map((link) =>
      link.text === "Impressum"
        ? { ...link, lang: null }
        : link.text === "GitHub"
          ? { ...link, rel: "noopener" }
          : link,
    );
    facts.legalLinks = facts.legalLinks.filter((link) => link.text !== "Datenschutz");
    expect(AriaChecks.of(facts).legalProblems("web")).toEqual([
      "legal: the legal line is a <div>, expected a <nav>",
      "legal: the <nav> has no aria-label",
      'legal: "Impressum" has no lang, expected lang="de" (guide §2: Impressum and Datenschutz stay German)',
      'legal: no "Datenschutz" link (guide §5.10)',
      'legal: the link "GitHub" opens a new tab without rel="noopener noreferrer"',
    ]);
    facts.legalLinks = legalLinks().map((link) =>
      link.text === "Datenschutz" ? { ...link, lang: "en" } : link,
    );
    expect(
      AriaChecks.of({ ...facts, legal: element("nav", { "aria-label": "Legal" }) }).legalProblems(
        "web",
      ),
    ).toEqual([
      'legal: "Datenschutz" has lang="en", expected lang="de" (guide §2: Impressum and Datenschutz stay German)',
    ]);
    expect(AriaChecks.of({ ...webAria(), legal: null }).legalProblems("web")).toEqual([
      'legal: no [data-chrome="legal"] in the web app (guide §5.10)',
    ]);
    expect(AriaChecks.of({ ...webAria(), legal: null }).legalProblems("embedded")).toEqual([]);
  });

  it("wants the pill to control a non-modal dialog in the web app", () => {
    const pill = (attributes: Record<string, string>) =>
      element("button", { "aria-label": "2 problems, 1 error", ...attributes }, "2 problems");
    const list = element("div", { role: "dialog", id: "cd-shell-problems-1" });
    const ok: AriaFacts = {
      ...webAria(),
      problems: pill({
        "aria-haspopup": "dialog",
        "aria-expanded": "false",
        "aria-controls": "cd-shell-problems-1",
      }),
      problemsControlled: list,
    };
    expect(AriaChecks.of(ok).pillPopupProblems("web")).toEqual([]);
    expect(
      AriaChecks.of({ ...ok, problems: pill({}), problemsControlled: null }).pillPopupProblems(
        "web",
      ),
    ).toEqual([
      'problems: the pill has aria-haspopup "", expected "dialog" (it opens the problems list)',
      'problems: the pill has aria-expanded "" while the list is closed, expected "false"',
      "problems: the pill has no aria-controls",
    ]);
    expect(
      AriaChecks.of({
        ...ok,
        problemsControlled: element("div", { role: "region", "aria-modal": "true" }),
      }).pillPopupProblems("web"),
    ).toEqual([
      'problems: aria-controls names a div with role "region", expected "dialog"',
      'problems: the problems list is aria-modal="true"; it is a non-modal popover (guide §5.10)',
    ]);
    expect(AriaChecks.of({ ...ok, problemsControlled: null }).pillPopupProblems("web")).toEqual([
      'problems: aria-controls="cd-shell-problems-1" names no element',
    ]);
    // embedded: only when the pill opens a list of the shell's own; the IDE pill opens the Problems view
    expect(AriaChecks.of({ ...ok, problems: pill({}) }).pillPopupProblems("embedded")).toEqual([]);
    expect(AriaChecks.of({ ...ok, problems: pill({}) }).pillPopupProblems("ide")).toEqual([]);
  });
});
