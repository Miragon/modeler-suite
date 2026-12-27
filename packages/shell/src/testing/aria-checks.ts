import type { ShellHost } from "../core/index.js";
import { ZoomShortcuts } from "./checks.js";
import { ElementText } from "./element-text.js";
import { DOM_ORDER, type AriaFacts } from "./facts.js";

/** Guide §2: these two stay German in every tool language. */
const GERMAN_LEGAL_LINKS = ["Impressum", "Datenschutz"] as const;

/** The roles, names and states of the chrome as the `aria` case reads them (guide §5, §13.5). */
export class AriaChecks {
  private constructor(private readonly facts: AriaFacts) {}

  static of(facts: AriaFacts): AriaChecks {
    return new AriaChecks(facts);
  }

  /** Roles, names, states, DOM order and tab stops of guide §5.4 to §5.14 and §12. */
  problems(host: ShellHost): string[] {
    return [
      ...this.languageProblems(host),
      ...this.menuProblems(),
      ...this.paletteProblems(),
      ...this.zoomProblems(),
      ...this.orderProblems(),
      ...this.primaryProblems(host),
      ...this.legalProblems(host),
    ];
  }

  /** The tool's language on the document or, embedded, on the root (guide §2, §12). */
  private languageProblems(host: ShellHost): string[] {
    const facts = this.facts;
    const problems: string[] = [];
    if (host === "embedded") {
      if (!facts.rootLang)
        problems.push(
          "root: an embedded shell root carries the tool's lang itself (guide §2, §12)",
        );
    } else if (!facts.documentLang) {
      problems.push("<html> has no lang (guide §2)");
    }
    return problems;
  }

  /** The menu trigger and the dropdown it controls (guide §5.4). */
  private menuProblems(): string[] {
    const facts = this.facts;
    const problems: string[] = [];
    const trigger = facts.trigger;
    if (!trigger) {
      problems.push('menu: no [data-chrome="menu"] trigger');
    } else {
      if (trigger.tag !== "button")
        problems.push(`menu: the trigger is a <${trigger.tag}>, expected a <button>`);
      if (!trigger.attributes["aria-label"])
        problems.push("menu: the icon-only trigger has no aria-label");
      if (trigger.attributes["aria-haspopup"] !== "menu") {
        problems.push(
          `menu: aria-haspopup is "${trigger.attributes["aria-haspopup"] ?? ""}", expected "menu"`,
        );
      }
      if (trigger.attributes["aria-expanded"] !== "false") {
        problems.push(
          `menu: aria-expanded is "${trigger.attributes["aria-expanded"] ?? ""}" while closed, expected "false"`,
        );
      }
      if (!trigger.attributes["aria-controls"]) {
        problems.push("menu: the trigger has no aria-controls");
      } else if (!facts.controlled) {
        problems.push(
          `menu: aria-controls="${trigger.attributes["aria-controls"]}" names no element`,
        );
      } else if (facts.controlled.attributes["role"] !== "menu") {
        problems.push(
          `menu: aria-controls names a ${facts.controlled.description} with role "${facts.controlled.attributes["role"] ?? ""}", expected "menu"`,
        );
      }
    }
    return problems;
  }

  /** The palette as a toolbar of buttons with one roving tab stop (guide §5.5). */
  private paletteProblems(): string[] {
    const facts = this.facts;
    const problems: string[] = [];
    if (!facts.palette) {
      problems.push('palette: no [data-chrome="palette"]');
    } else {
      const toolbar = facts.toolbar;
      if (!toolbar || toolbar.attributes["role"] !== "toolbar") {
        problems.push('palette: .djs-palette-entries has no role="toolbar"');
      } else if (!toolbar.attributes["aria-label"]) {
        problems.push("palette: the toolbar has no aria-label");
      }
      for (const entry of facts.entries) {
        const action = entry.attributes["data-action"] ?? entry.description;
        if (entry.attributes["role"] !== "button")
          problems.push(`palette: entry "${action}" has no role="button"`);
        if (!entry.attributes["aria-label"])
          problems.push(`palette: entry "${action}" has no aria-label (title)`);
        const tabindex = entry.attributes["tabindex"];
        if (tabindex !== "0" && tabindex !== "-1") {
          problems.push(
            `palette: entry "${action}" has tabindex "${tabindex ?? ""}", expected roving 0/-1`,
          );
        }
      }
      const stops = facts.entries.filter((entry) => entry.attributes["tabindex"] === "0");
      if (facts.entries.length > 0 && stops.length !== 1) {
        problems.push(
          `palette: ${stops.length} entries with tabindex="0", expected exactly one (roving tabindex)`,
        );
      }
      const tools = facts.entries.filter(
        (entry) =>
          entry.group === "tools" && (entry.attributes["data-action"] ?? "").endsWith("-tool"),
      );
      for (const tool of tools) {
        const pressed = tool.attributes["aria-pressed"];
        if (pressed !== "true" && pressed !== "false") {
          problems.push(`palette: tool "${tool.attributes["data-action"]}" has no aria-pressed`);
        }
      }
      const pressed = tools.filter((tool) => tool.attributes["aria-pressed"] === "true");
      if (pressed.length > 1)
        problems.push(`palette: ${pressed.length} tools are aria-pressed at once`);
    }
    return problems;
  }

  /** The zoom panel, its buttons, shortcuts and readout (guide §5.8). */
  private zoomProblems(): string[] {
    const facts = this.facts;
    const problems: string[] = [];
    const zoom = facts.zoom;
    if (!zoom) {
      problems.push('zoom: no [data-chrome="zoom"]');
    } else {
      if (zoom.attributes["role"] !== "group") problems.push('zoom: the panel has no role="group"');
      if (!zoom.attributes["aria-label"]) problems.push("zoom: the panel has no aria-label");
      const shortcuts = new ZoomShortcuts(facts.platform).expected();
      for (const button of ["out", "actual", "in", "fit"] as const) {
        const control = facts.zoomButtons[button];
        if (!control) {
          problems.push(`zoom: no [data-zoom="${button}"] button`);
          continue;
        }
        if (control.tag !== "button")
          problems.push(`zoom: [data-zoom="${button}"] is a <${control.tag}>`);
        if (!new ElementText(control).name())
          problems.push(`zoom: [data-zoom="${button}"] has no accessible name`);
        if (control.attributes["aria-keyshortcuts"] !== shortcuts[button]) {
          problems.push(
            `zoom: [data-zoom="${button}"] aria-keyshortcuts is "${control.attributes["aria-keyshortcuts"] ?? ""}", expected "${shortcuts[button]}" (${facts.platform})`,
          );
        }
        if (control.disabled) {
          problems.push(
            `zoom: [data-zoom="${button}"] is natively disabled; aria-disabled keeps the focus (guide §5.8)`,
          );
        }
      }
      const readout = facts.zoomButtons.actual;
      if (readout) {
        if (!/\d/.test(readout.text))
          problems.push(`zoom: the readout shows "${readout.text}", expected a percentage`);
        const label = ElementText.normalize(readout.attributes["aria-label"] ?? "");
        if (!label.includes(readout.text)) {
          problems.push(
            `zoom: the readout's aria-label "${label}" does not name the current zoom "${readout.text}"`,
          );
        }
        if (readout.attributes["aria-disabled"] === "true")
          problems.push("zoom: the readout is never disabled");
      }
    }
    return problems;
  }

  /** DOM order, the canvas's name, tab stops and native titles (guide §5.6, §5.14). */
  private orderProblems(): string[] {
    const facts = this.facts;
    const problems: string[] = [];
    const present = new Set(facts.order);
    const expectedOrder = DOM_ORDER.filter((part) => present.has(part));
    if (facts.order.join() !== expectedOrder.join()) {
      problems.push(
        `DOM order is ${facts.order.join(", ")}; expected ${expectedOrder.join(", ")} (guide §5.14)`,
      );
    }
    if (!present.has("canvas"))
      problems.push("canvas: no diagram-js <svg> (.djs-container > svg) in the root");
    const canvas = facts.canvas;
    if (
      canvas &&
      !ElementText.normalize(canvas.attributes["aria-label"] ?? "") &&
      !canvas.attributes["aria-labelledby"]
    ) {
      problems.push(
        'canvas: the focusable <svg> has no accessible name (WCAG 4.1.2); shellModule names it role="application" with messages.canvas',
      );
    }
    for (const element of facts.positiveTabindex)
      problems.push(`positive tabindex on ${element} (guide §5.14)`);
    for (const element of facts.titled) {
      problems.push(`${element} has a native title; the chrome tooltip replaces it (guide §5.6)`);
    }
    return problems;
  }

  /** The optional islands once the harness showed them. */
  optionalIslandProblems(shown: ReadonlySet<string>): string[] {
    return [
      ...(shown.has("problems") ? this.#problemsPillProblems() : []),
      ...(shown.has("status") ? this.#statusProblems() : []),
      ...(shown.has("legend") ? this.#legendProblems() : []),
      ...(shown.has("inspector") ? this.#inspectorProblems() : []),
    ];
  }

  #problemsPillProblems(): string[] {
    const pill = this.facts.problems;
    if (!pill?.visible) return ["problems: the pill is not visible after show.problems"];
    const problems: string[] = [];
    if (pill.tag !== "button")
      problems.push(`problems: the pill is a <${pill.tag}>, expected a <button>`);
    const label = ElementText.normalize(pill.attributes["aria-label"] ?? "");
    if (!label) problems.push("problems: the pill has no aria-label (count and errors)");
    else if (!label.includes(pill.text)) {
      problems.push(
        `problems: the aria-label "${label}" does not contain the visible text "${pill.text}"`,
      );
    }
    return problems;
  }

  #statusProblems(): string[] {
    const status = this.facts.status;
    if (!status?.visible) return ["status: the status box is not visible after show.status"];
    const role = status.attributes["role"];
    const severity = status.attributes["data-severity"];
    const expected = severity === "danger" ? "alert" : "status";
    if (role === expected) return [];
    return [
      `status: role is "${role ?? ""}" for data-severity="${severity ?? ""}", expected "${expected}"`,
    ];
  }

  #legendProblems(): string[] {
    const facts = this.facts;
    if (!facts.legend?.visible) return ["legend: the legend is not visible after show.legend"];
    const problems: string[] = [];
    if (!facts.legendTitle)
      problems.push("legend: the card is not labelled by its title (aria-labelledby)");
    if (!facts.legendClose || !facts.legendClose.attributes["aria-label"]) {
      problems.push("legend: the close button has no aria-label");
    }
    return problems;
  }

  #inspectorProblems(): string[] {
    const inspector = this.facts.inspector;
    if (!inspector?.visible)
      return ["inspector: the inspector is not visible after show.inspector"];
    const problems: string[] = [];
    if (inspector.tag !== "aside")
      problems.push(`inspector: a <${inspector.tag}>, expected an <aside>`);
    if (!inspector.attributes["aria-label"])
      problems.push("inspector: the <aside> has no aria-label");
    return problems;
  }

  /** The primary action's role and name (guide §5.7, §5.15, WCAG 2.5.3). */
  primaryProblems(host: ShellHost): string[] {
    const facts = this.facts;

    const primary = facts.primary;
    if (!primary || host !== "web") return [];
    const problems: string[] = [];
    if (primary.tag !== "button") problems.push(`primary: a <${primary.tag}>, expected a <button>`);
    const label = ElementText.normalize(primary.attributes["aria-label"] ?? "");
    if (!label) {
      problems.push(
        "primary: no aria-label; it names the action also while the label is collapsed (guide §5.15)",
      );
    } else if (!facts.primaryCollapsed && primary.text && !label.includes(primary.text)) {
      problems.push(
        `primary: the aria-label "${label}" does not contain the visible label "${primary.text}" (WCAG 2.5.3)`,
      );
    }
    if (primary.disabled) {
      problems.push(
        "primary: natively disabled; a disabled primary action keeps the focus with aria-disabled (guide §8)",
      );
    }
    return problems;
  }

  /** The legal line's landmark and languages (guide §2, §5.10). */
  legalProblems(host: ShellHost): string[] {
    const facts = this.facts;

    if (host !== "web") return [];
    const legal = facts.legal;
    if (!legal) return ['legal: no [data-chrome="legal"] in the web app (guide §5.10)'];
    const problems: string[] = [];
    if (legal.tag !== "nav")
      problems.push(`legal: the legal line is a <${legal.tag}>, expected a <nav>`);
    if (!ElementText.normalize(legal.attributes["aria-label"] ?? ""))
      problems.push("legal: the <nav> has no aria-label");
    for (const text of GERMAN_LEGAL_LINKS) {
      const link = facts.legalLinks.find((candidate) => candidate.text === text);
      if (!link) {
        problems.push(`legal: no "${text}" link (guide §5.10)`);
      } else if (link.lang !== "de") {
        problems.push(
          `legal: "${text}" has ${link.lang === null ? "no lang" : `lang="${link.lang}"`}, expected lang="de" (guide §2: Impressum and Datenschutz stay German)`,
        );
      }
    }
    for (const link of facts.legalLinks) {
      if (link.target !== "_blank") continue;
      const rel = (link.rel ?? "").split(/\s+/);
      if (!rel.includes("noopener") || !rel.includes("noreferrer")) {
        problems.push(
          `legal: the link "${link.text}" opens a new tab without rel="noopener noreferrer"`,
        );
      }
    }
    return problems;
  }

  /** The pill as the trigger of the problems list (guide §5.10): web, and embedded when it opens one. */
  pillPopupProblems(host: ShellHost): string[] {
    const facts = this.facts;

    const pill = facts.problems;
    if (!pill || host === "ide") return [];
    const haspopup = pill.attributes["aria-haspopup"];
    if (host === "embedded" && haspopup === undefined) return [];
    const problems: string[] = [];
    if (haspopup !== "dialog") {
      problems.push(
        `problems: the pill has aria-haspopup "${haspopup ?? ""}", expected "dialog" (it opens the problems list)`,
      );
    }
    if (pill.attributes["aria-expanded"] !== "false") {
      problems.push(
        `problems: the pill has aria-expanded "${pill.attributes["aria-expanded"] ?? ""}" while the list is closed, expected "false"`,
      );
    }
    const controls = pill.attributes["aria-controls"];
    if (!controls) {
      problems.push("problems: the pill has no aria-controls");
    } else if (!facts.problemsControlled) {
      problems.push(`problems: aria-controls="${controls}" names no element`);
    } else {
      const role = facts.problemsControlled.attributes.role;
      if (role !== "dialog") {
        problems.push(
          `problems: aria-controls names a ${facts.problemsControlled.description} with role "${role ?? ""}", expected "dialog"`,
        );
      }
      if (facts.problemsControlled.attributes["aria-modal"] === "true") {
        problems.push(
          'problems: the problems list is aria-modal="true"; it is a non-modal popover (guide §5.10)',
        );
      }
    }
    return problems;
  }
}
