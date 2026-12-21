import type { Appearance, AppearanceChoice, ShellHost, Theme } from "../core/index.js";
import type { AppearanceFacts } from "./facts.js";
import { ModelerThemes } from "./modeler-themes.js";

/** What the appearance is judged on: the facts, the host and what was requested. */
interface AppearanceJudgement {
  readonly facts: AppearanceFacts;
  readonly host: ShellHost;
  readonly requested: Appearance;
  readonly themes: readonly Theme[];
  readonly webChoice?: AppearanceChoice | undefined;
}

export interface AppearanceVerdict {
  problems: string[];
}

type ThemedElement = AppearanceFacts["themed"][number];

/** The mode the shell has to show, and how a failure names it. */
interface ExpectedMode {
  expected: Appearance;
  /** The theme the mode carrier holds: the web app's carrier can differ from the mode it shows. */
  carrierTheme: string;
  label: string;
}

/**
 * The appearance the shell shows, judged against what was requested.
 */
export class AppearanceCheck {
  readonly #judgement: AppearanceJudgement;
  readonly #ownDocument: boolean;

  constructor(judgement: AppearanceJudgement) {
    this.#judgement = judgement;
    this.#ownDocument = judgement.host !== "embedded";
  }

  /**
   * No half-dark (guide §13.3, §13.5): one mode on `<html>` (own document) or the root (embedded).
   * With `webChoice`, the web app's own expectation for the stored choice (`system` without one):
   * `<html>` carries the choice and the page shows its mode under the emulated system preference.
   */
  verdict(): AppearanceVerdict {
    const { facts } = this.#judgement;
    const mode = this.#expectedMode();
    const carrier = this.#ownDocument
      ? facts.themed.find((element) => element.isDocument && element.theme !== null)
      : facts.themed.find((element) => element.relation === "self" && element.theme !== null);
    return {
      problems: [
        ...this.#carrierProblems(carrier, mode),
        ...this.#strayProblems(carrier),
        ...this.#documentClassProblems(),
        ...this.#partProblems(carrier, mode),
      ],
    };
  }

  #expectedMode(): ExpectedMode {
    const { facts, requested, themes, webChoice } = this.#judgement;
    const web =
      webChoice === undefined
        ? undefined
        : ModelerThemes.of(themes).expectedWebMode(requested, webChoice);
    const expected =
      web?.effective ??
      (this.#ownDocument
        ? ModelerThemes.of(themes).expectedAppearance(requested)
        : AppearanceCheck.#expectedEmbeddedAppearance(facts, themes));
    const carrierTheme = web?.carrier ?? expected.theme;
    const described =
      carrierTheme === expected.theme
        ? AppearanceCheck.#describeAppearance(expected)
        : `${carrierTheme} showing ${AppearanceCheck.#describeAppearance(expected)}`;
    const label = this.#ownDocument
      ? `requested ${AppearanceCheck.#describeAppearance(requested)}, expected ${described}`
      : `host page ${AppearanceCheck.#describeAppearance(requested)}, expected ${described}`;
    return { expected, carrierTheme, label };
  }

  #carrierProblems(carrier: ThemedElement | undefined, mode: ExpectedMode): string[] {
    const { expected, carrierTheme, label } = mode;
    if (!carrier) {
      return [
        this.#ownDocument
          ? `<html> has no data-cd-theme (${label}); the host always writes it, also "light" (guide §13.3)`
          : `the embedded root has no data-cd-theme (${label}): it takes the host page's mode instead of its own (guide §13.3)`,
      ];
    }
    const problems: string[] = [];
    if (carrier.theme !== carrierTheme) {
      problems.push(`${carrier.description} has data-cd-theme="${carrier.theme}" (${label})`);
    }
    if ((carrier.kontrast ?? undefined) !== expected.kontrast) {
      problems.push(
        `${carrier.description} has ${carrier.kontrast ? `data-cd-kontrast="${carrier.kontrast}"` : "no data-cd-kontrast"} (${label})`,
      );
    }
    return problems;
  }

  /** The elements besides the carrier that carry a mode of their own. */
  #strayProblems(carrier: ThemedElement | undefined): string[] {
    const problems: string[] = [];
    for (const element of this.#judgement.facts.themed) {
      if (element === carrier) continue;
      const stray = this.#ownDocument
        ? !element.isDocument || element.theme === null
        : element.relation === "descendant" || element.relation === "self";
      if (!stray) continue;
      const values = [
        element.theme !== null ? `data-cd-theme="${element.theme}"` : "",
        element.kontrast !== null ? `data-cd-kontrast="${element.kontrast}"` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const sameMode =
        carrier !== undefined &&
        element.theme === carrier.theme &&
        element.kontrast === carrier.kontrast;
      problems.push(
        element.theme === null
          ? `${element.description} carries ${values} without data-cd-theme on the same element (guide §13.3)`
          : sameMode
            ? `${element.description} repeats ${values}: in an own document the attributes stand only on <html> (guide §13.5)`
            : `${element.description} carries ${values}: a second mode inside the modeler is half-dark (guide §13.5)`,
      );
    }
    return problems;
  }

  #documentClassProblems(): string[] {
    const reset = this.#judgement.facts.documentClasses.includes("cd-shell-document");
    if (this.#ownDocument && !reset) {
      return [
        "<html> lacks cd-shell-document in an own document (the reset of the webview's host styles)",
      ];
    }
    if (!this.#ownDocument && reset) {
      return [
        "<html> of a foreign page carries cd-shell-document: the own-document reset restyles the host page",
      ];
    }
    return [];
  }

  /** Every part's color scheme and roles, against the mode and the shell root's roles. */
  #partProblems(carrier: ThemedElement | undefined, mode: ExpectedMode): string[] {
    const { facts } = this.#judgement;
    const { expected, label } = mode;
    const problems: string[] = [];
    const reference = facts.parts[0];
    if (reference && !reference.roles["--cd-ui-text"]) {
      problems.push(
        "--cd-ui-text is empty at the shell root: the vendored cd-tokens.generated.css is not loaded",
      );
    }
    for (const part of facts.parts) {
      const schemes = part.colorScheme.split(/\s+/);
      const dark = schemes.includes("dark");
      const light = schemes.includes("light");
      if (expected.theme === "light" && (dark || (carrier && !light))) {
        problems.push(`${part.name}: color-scheme is "${part.colorScheme}" (${label})`);
      }
      if (expected.theme === "dark" && (!dark || light)) {
        problems.push(`${part.name}: color-scheme is "${part.colorScheme}" (${label})`);
      }
      if (reference && part !== reference) {
        for (const [role, value] of Object.entries(part.roles)) {
          if (value !== reference.roles[role]) {
            problems.push(
              `${part.name}: ${role} resolves to "${value}", the root to "${reference.roles[role] ?? ""}" (half-dark)`,
            );
          }
        }
      }
    }
    for (const required of ["dropdown", "tooltip"]) {
      if (!facts.parts.some((part) => part.name === required)) {
        problems.push(
          `${required}: not visible when the kit opened it, so its mode was not checked`,
        );
      }
    }
    return problems;
  }

  static #describeAppearance(appearance: Appearance): string {
    return appearance.kontrast ? `${appearance.theme} + ${appearance.kontrast}` : appearance.theme;
  }

  /**
   * What an embedded root must show (guide §13.3): its first mode whatever the page shows, the one a
   * light-only renderer draws for any request through the contract's `appearance` surface
   * (`@miragon/modeler-api` 1.5), with the page's high contrast taken over from the nearest mode
   * carrier above it.
   */
  static #expectedEmbeddedAppearance(facts: AppearanceFacts, themes: readonly Theme[]): Appearance {
    const fallback = themes[0];
    if (fallback === undefined)
      throw new Error("@miragon/modeler-shell conformance: harness.themes is empty");
    const host = facts.themed.filter((element) => element.relation === "ancestor").at(-1);
    return host?.kontrast === "hoch" ? { theme: fallback, kontrast: "hoch" } : { theme: fallback };
  }
}
