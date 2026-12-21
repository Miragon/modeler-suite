import { type AppearanceChoice, type ShellHost, type Theme } from "../core/index.js";
import type { MenuEntryFacts } from "./facts.js";
import type { ModeChange } from "./page-tools.js";
import type { WebModeFacts } from "./web-facts.js";

/**
 * The language a page speaks, which decides the words the chrome has to use.
 */
export class PageLanguage {
  readonly #lang: string;

  constructor(lang: string) {
    this.#lang = lang;
  }

  /** Whether the tool speaks English, so the kit may compare names with the shell's default messages. */
  speaksEnglish(): boolean {
    const lang = this.#lang;
    return /^en(-|$)/i.test(lang.trim());
  }
}

/**
 * The web app's menu entries.
 */
export class WebMenuEntries {
  readonly #entries: readonly MenuEntryFacts[];

  constructor(entries: readonly MenuEntryFacts[]) {
    this.#entries = entries;
  }

  /**
   * The web app's File and Appearance groups (guide §5.4, §13.3): groups in the fixed order, the File
   * group's ids, order and icons, the Appearance radio group of a dark-capable modeler with its three
   * options and exactly the expected one checked; neither group outside the web app.
   */
  groupProblems(
    host: ShellHost,
    themes: readonly Theme[],
    choice: AppearanceChoice = "system",
  ): string[] {
    const entries = this.#entries;
    const problems: string[] = [];
    const file = entries.filter((entry) => entry.group === "file");
    const appearance = entries.filter((entry) => entry.group === "appearance");
    if (host !== "web") {
      const guide =
        host === "ide"
          ? "its file actions are native (guide §13.5)"
          : "the host owns file and mode (guide §5.2)";
      if (file.length > 0) problems.push(`menu: the ${host} host shows a File group; ${guide}`);
      if (appearance.length > 0)
        problems.push(`menu: the ${host} host shows an Appearance group; ${guide}`);
      return problems;
    }

    return [
      ...this.#orderProblems(),
      ...WebMenuEntries.#fileProblems(file),
      ...(themes.includes("dark") ? this.#appearanceGroupProblems(appearance, choice) : []),
    ];
  }

  /** The groups stand in the fixed order (guide §5.4). */
  #orderProblems(): string[] {
    const sequence: string[] = [];
    for (const entry of this.#entries) {
      if (entry.group && sequence.at(-1) !== entry.group) sequence.push(entry.group);
    }
    const rank = (group: string) =>
      MENU_GROUP_ORDER.indexOf(group as (typeof MENU_GROUP_ORDER)[number]);
    const ordered = sequence.every(
      (group, index) => index === 0 || rank(sequence[index - 1]!) < rank(group),
    );
    if (ordered) return [];
    return [
      `menu: the groups stand in the order ${sequence.join(", ")}; expected File, Model, Export, Appearance, Help (guide §5.4)`,
    ];
  }

  /** The File group's ids, order and icons (guide §5.4). */
  static #fileProblems(file: readonly MenuEntryFacts[]): string[] {
    const problems: string[] = [];
    const known = FILE_ENTRIES.map((entry) => entry.id);
    for (const entry of file) {
      const spec = FILE_ENTRIES.find((candidate) => candidate.id === entry.menuId);
      if (!spec) {
        problems.push(
          `menu: File entry "${entry.name}" has data-menu-id "${entry.menuId ?? ""}"; the shell builds the File group from ${known.join(", ")}`,
        );
        continue;
      }
      if (entry.role !== "menuitem")
        problems.push(`menu: File entry "${entry.name}" is a ${entry.role}, expected a menuitem`);
      if (spec.icon && !entry.icon)
        problems.push(`menu: File entry "${entry.name}" has no icon (guide §5.4)`);
      if (!spec.icon && entry.icon) {
        problems.push(
          `menu: File entry "${entry.name}" carries an icon; the guide gives ${entry.menuId} none (guide §5.14)`,
        );
      }
    }
    const fileIds = file.map((entry) => entry.menuId ?? "");
    const expectedIds = known.filter((id) => fileIds.includes(id));
    if (fileIds.join() !== expectedIds.join() && fileIds.every((id) => known.includes(id))) {
      problems.push(
        `menu: the File group reads ${fileIds.join(", ")}; expected the order ${expectedIds.join(", ")} (guide §5.4)`,
      );
    }
    return problems;
  }

  /** A dark-capable modeler's Appearance radio group, its three options and the one checked (guide §13.3). */
  #appearanceGroupProblems(
    appearance: readonly MenuEntryFacts[],
    choice: AppearanceChoice,
  ): string[] {
    if (appearance.length === 0) {
      return ["menu: a dark-capable modeler shows no Appearance group (guide §5.4, §13.3)"];
    }
    const problems: string[] = [];
    const values = appearance.map((entry) => entry.value ?? "");
    if (values.join() !== APPEARANCE_VALUES.join()) {
      problems.push(
        `menu: the Appearance options are ${values.join(", ")}; expected system, light, dark (guide §13.3)`,
      );
    }
    for (const entry of appearance) {
      if (entry.role !== "menuitemradio" || entry.menuId !== "appearance") {
        problems.push(
          `menu: Appearance option "${entry.name}" is a ${entry.role} in "${entry.menuId ?? ""}"; expected a menuitemradio of the radio group "appearance"`,
        );
      }
    }
    problems.push(...this.appearanceChoiceProblems(choice));
    return problems;
  }

  /** The Appearance radio group checks exactly `choice` (`aria-checked`, guide §12). */
  appearanceChoiceProblems(choice: AppearanceChoice): string[] {
    const entries = this.#entries;
    const checked = entries
      .filter((entry) => entry.group === "appearance" && entry.checked === "true")
      .map((entry) => entry.value ?? "");
    return checked.length === 1 && checked[0] === choice
      ? []
      : [
          `menu: the Appearance group checks ${checked.length > 0 ? checked.join(", ") : "nothing"}; expected "${choice}" (aria-checked, guide §12)`,
        ];
  }

  /** Guide §13.3: a light-only modeler has no Appearance group. */
  lightOnlyProblems(themes: readonly Theme[]): string[] {
    const entries = this.#entries;
    if (themes.includes("dark")) return [];
    return entries.some((entry) => entry.group === "appearance" || entry.menuId === "appearance")
      ? ["menu: a light-only modeler shows the Appearance group; it comes with dark (guide §13.3)"]
      : [];
  }
}

/**
 * The web app's mode as the page shows it.
 */
export class WebModeCheck {
  readonly #facts: WebModeFacts;

  constructor(facts: WebModeFacts) {
    this.#facts = facts;
  }

  // ---- appearance (web) ----
  /** What the web app's document carries for `choice` (guide §13.3), computed independently of the shell. */
  /**
   * `<html>`, the meta tags and the stored choice of the web app (guide §13.3): light-only static
   * light with one `theme-color` without `media`; dark-capable `system` with `color-scheme` "light
   * dark" and two `theme-color`s by `media`, a fixed choice stored and on both metas.
   */
  problems(
    themes: readonly Theme[],
    choice: AppearanceChoice,
    colors: { light: string; dark: string } | undefined,
  ): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    const dark = themes.includes("dark");
    if (!dark) {
      const metas = facts.themeColors;
      if (metas.length !== 1 || metas[0]?.media !== null) {
        problems.push(
          `mode: a light-only web app carries one theme-color without media (guide §13.3); found ${metas.map((meta) => (meta.media ? `${meta.content} (${meta.media})` : meta.content)).join(", ") || "none"}`,
        );
      }
      if (facts.colorScheme !== null && facts.colorScheme.split(/\s+/).includes("dark")) {
        problems.push(`mode: a light-only web app declares color-scheme "${facts.colorScheme}"`);
      }
      return problems;
    }
    const label = choice === "system" ? "System" : choice === "dark" ? "Dark" : "Light";
    const expectedScheme = choice === "system" ? "light dark" : choice;
    if (facts.colorScheme !== expectedScheme) {
      problems.push(
        `mode: with ${label} <meta name="color-scheme"> reads "${facts.colorScheme ?? "(none)"}", expected "${expectedScheme}" (guide §13.3)`,
      );
    }
    const stored = choice === "system" ? null : choice;
    if (!facts.storageBlocked && facts.stored !== stored) {
      problems.push(
        stored === null
          ? `mode: with System localStorage keeps miragon.darstellung="${facts.stored ?? ""}"; System removes the entry (guide §13.3)`
          : `mode: with ${label} localStorage holds miragon.darstellung=${facts.stored === null ? "(none)" : `"${facts.stored}"`}, expected "${stored}" (guide §13.3)`,
      );
    }
    const byMedia = (scheme: "light" | "dark") =>
      facts.themeColors.find(
        (meta) => meta.media?.replace(/\s+/g, "") === `(prefers-color-scheme:${scheme})`,
      );
    const light = byMedia("light");
    const darkMeta = byMedia("dark");
    if (!light || !darkMeta) {
      problems.push(
        "mode: a dark-capable web app carries two theme-color metas, one per prefers-color-scheme (guide §13.3)",
      );
    } else if (colors) {
      const want = choice === "system" ? colors : { light: colors[choice], dark: colors[choice] };
      if (light.content !== want.light || darkMeta.content !== want.dark) {
        problems.push(
          `mode: with ${label} the theme-color metas read ${light.content} (light) and ${darkMeta.content} (dark), expected ${want.light} and ${want.dark} (guide §13.3)`,
        );
      }
    }
    return problems;
  }
}

/**
 * The changes of the web app's mode as the system preference switched.
 */
export class ModeChanges {
  readonly #changes: readonly ModeChange[];

  constructor(changes: readonly ModeChange[]) {
    this.#changes = changes;
  }

  /** Guide §13.3, §7: one switch changes `<html>` and every meta tag in one frame, transitions off for it. */
  problems(label: string): string[] {
    const changes = this.#changes;
    const relevant = changes.filter((change) =>
      ["theme", "color-scheme", "theme-color"].includes(change.part),
    );
    if (relevant.length === 0)
      return [`mode: choosing ${label} changed nothing on <html> or its meta tags`];
    const problems: string[] = [];
    const frames = [...new Set(relevant.map((change) => change.frame))];
    if (frames.length > 1) {
      const parts = relevant.map((change) => `${change.part} in frame ${change.frame}`).join(", ");
      problems.push(
        `mode: choosing ${label} changed ${parts}; one frame for all of them (guide §13.3)`,
      );
    }
    const first = Math.min(...frames);
    if (
      !changes.some(
        (change) =>
          change.part === "no-transition" && change.value === "on" && change.frame === first,
      )
    ) {
      problems.push(
        `mode: choosing ${label} switched without cd-shell-no-transition on <html> in that frame (guide §7: no colour fades)`,
      );
    }
    return problems;
  }
}

/** The Miragon legal pages, from the corporate-identity docs-site kit (`miragon/legal.ts`). */
export const MIRAGON_HOME = "https://www.miragon.io/";
export const MIRAGON_IMPRESSUM = "https://www.miragon.io/impressum/";
export const MIRAGON_DATENSCHUTZ = "https://www.miragon.io/datenschutz/";

// ---- aria (extended) ----

/** The fixed order of the menu groups (guide §5.4). */
const MENU_GROUP_ORDER = ["file", "model", "export", "appearance", "help"] as const;

/** The File group's entries in their order, and whether the guide gives each an icon (§5.4, §5.14). */
const FILE_ENTRIES: ReadonlyArray<{ id: string; icon: boolean }> = [
  { id: "new-diagram", icon: true },
  { id: "open", icon: true },
  { id: "show-example", icon: false },
  { id: "import", icon: true },
];

const APPEARANCE_VALUES: readonly AppearanceChoice[] = ["system", "light", "dark"];

// ---- toasts ----

// ---- problemsList ----
