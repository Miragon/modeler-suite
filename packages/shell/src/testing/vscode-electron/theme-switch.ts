import { VSCODE_COLOR_THEMES, type VsCodeColorTheme } from "./themes.js";
import { Poll } from "./wait.js";
import { VsCodeThemeKind, type ColorThemeKind } from "../vscode-theme-kind.js";

/** The color theme `.monaco-workbench` shows. */
export interface WorkbenchTheme {
  /** `vs`, `vs-dark`, `hc-black` or `hc-light`; undefined when the workbench has none. */
  type: string | undefined;
  /** The theme's own class, `<extension id>-<theme file>` (`vscode-theme-defaults-themes-light_modern-json`). */
  id: string | undefined;
}

export interface WorkbenchThemeSwitchOptions {
  theme: VsCodeColorTheme;
  /** Writes `workbench.colorTheme` into the profile's `settings.json`. */
  writeSettings: (colorTheme: string) => Promise<void>;
  /** The classes of `.monaco-workbench`. */
  readWorkbench: () => Promise<readonly string[]>;
  /** The whole switch, every retry included. */
  timeoutMs: number;
  /** How long VS Code gets to notice one write before the next; default 2 s, at most a quarter of `timeoutMs`. */
  retryAfterMs?: number | undefined;
  /** Between two reads of the workbench; default 100 ms. */
  intervalMs?: number | undefined;
  /** The themes the workbench showed earlier in the run, by `workbenchThemeKey`, to name what it shows. */
  names?: ReadonlyMap<string, string> | undefined;
  log?: ((line: string) => void) | undefined;
}

export interface WorkbenchThemeSwitch {
  switched: boolean;
  /** What the workbench showed at the last read. */
  shown: WorkbenchTheme;
  /** The `workbench.colorTheme` values written, in order. */
  written: string[];
  ms: number;
}

/** A switch took at most 0.9 s, under load too; a write VS Code missed stayed missed for the whole timeout. */
export const THEME_RETRY_AFTER_MS = 2_000;
const DEFAULT_INTERVAL_MS = 100;

const THEME_TYPE_CLASSES: readonly string[] = VSCODE_COLOR_THEMES.map(({ kind }) =>
  VsCodeThemeKind.of(kind).workbenchClass(),
);

/**
 * Switches the workbench's colour theme: one switch, which remembers what it wrote and what the
 * workbench showed last.
 */
export class ThemeSwitch {
  readonly #options: WorkbenchThemeSwitchOptions;
  readonly #started = performance.now();
  readonly #deadline: number;
  readonly #written: string[] = [];
  #shown: WorkbenchTheme = { type: undefined, id: undefined };

  private constructor(options: WorkbenchThemeSwitchOptions) {
    this.#options = options;
    this.#deadline = this.#started + options.timeoutMs;
  }

  static #seconds(ms: number): string {
    return `${(ms / 1000).toFixed(1)} s`;
  }

  /**
   * VS Code adds a theme's two classes, its type and its own, in one `classList.add`, so the theme's
   * own class directly follows the type class.
   */
  static workbenchThemeOf(classes: readonly string[]): WorkbenchTheme {
    const index = classes.findIndex((name) => THEME_TYPE_CLASSES.includes(name));
    if (index < 0) return { type: undefined, id: undefined };
    return { type: classes[index], id: classes[index + 1] };
  }

  static workbenchThemeKey(shown: WorkbenchTheme): string {
    return [shown.type, shown.id].filter(Boolean).join(".");
  }

  /** `Default Light Modern (.vs.vscode-theme-defaults-themes-light_modern-json)`, or only the classes. */
  static describeWorkbenchTheme(
    shown: WorkbenchTheme,
    names: ReadonlyMap<string, string> = new Map(),
  ): string {
    if (!shown.type) return "no theme class on .monaco-workbench";
    const key = ThemeSwitch.workbenchThemeKey(shown);
    const name = names.get(key);
    return name ? `${name} (.${key})` : `.${key}`;
  }

  /**
   * A default theme of neither the requested kind nor the shown one: the workbench visibly switches to
   * it, so VS Code read that write, and the requested theme after it is a change again even when VS
   * Code had read the requested one before without applying it.
   */
  static detourTheme(requested: ColorThemeKind, shownType: string | undefined): VsCodeColorTheme {
    return VSCODE_COLOR_THEMES.find(
      (theme) =>
        theme.kind !== requested && VsCodeThemeKind.of(theme.kind).workbenchClass() !== shownType,
    )!;
  }

  /**
   * Writes the theme and waits for the workbench to show its class. VS Code notices the write through
   * its file watcher, and now and then it does not switch at all. Unswitched after `retryAfterMs`, the
   * driver writes the setting again (for a change event VS Code missed); unswitched after another
   * `retryAfterMs`, it switches through `detourTheme` and back (for a change VS Code read but did not
   * apply, which an identical write cannot change). It waits for the detour until `retryAfterMs` before
   * the deadline, then writes the requested theme and waits for the rest of `timeoutMs`. When the
   * detour never showed, the requested theme counts only if the workbench still shows it at the
   * deadline.
   */
  static async switchWorkbenchTheme(
    options: WorkbenchThemeSwitchOptions,
  ): Promise<WorkbenchThemeSwitch> {
    return new ThemeSwitch(options).#switch();
  }

  async #switch(): Promise<WorkbenchThemeSwitch> {
    const { theme } = this.#options;
    const retryAfterMs = Math.min(
      this.#options.retryAfterMs ?? THEME_RETRY_AFTER_MS,
      this.#options.timeoutMs / 4,
    );
    await this.#write(theme);
    if (await this.#shows(theme.kind, retryAfterMs)) return this.#outcome(true);
    this.#log(
      `${theme.name}: the workbench still shows ${this.#describe()} after ${ThemeSwitch.#seconds(this.#elapsed())}, writing the setting again`,
    );
    await this.#write(theme);
    if (await this.#shows(theme.kind, retryAfterMs)) return this.#outcome(true);
    const detour = ThemeSwitch.detourTheme(theme.kind, this.#shown.type);
    this.#log(
      `${theme.name}: the workbench still shows ${this.#describe()} after ${ThemeSwitch.#seconds(this.#elapsed())}, switching through ${detour.name}`,
    );
    await this.#write(detour);
    // A VS Code slow enough to show the detour only after the way back would end on the detour.
    const detourShown = await this.#shows(
      detour.kind,
      this.#deadline - retryAfterMs - performance.now(),
    );
    if (detourShown) {
      await this.#write(theme);
      return this.#outcome(await this.#shows(theme.kind, Number.POSITIVE_INFINITY));
    }
    this.#log(
      `${theme.name}: the workbench never showed ${detour.name} and shows ${this.#describe()} after ${ThemeSwitch.#seconds(this.#elapsed())}, writing the setting again`,
    );
    await this.#write(theme);
    // The detour may still be on its way, so a theme shown before the deadline proves nothing yet.
    return this.#outcome(await this.#showsAtDeadline(theme.kind), "shows it at the deadline,");
  }

  #log(line: string): void {
    this.#options.log?.(line);
  }

  #elapsed(): number {
    return Math.round(performance.now() - this.#started);
  }

  #describe(): string {
    return ThemeSwitch.describeWorkbenchTheme(this.#shown, this.#options.names);
  }

  async #write(colorTheme: VsCodeColorTheme): Promise<void> {
    this.#written.push(colorTheme.name);
    await this.#options.writeSettings(colorTheme.name);
  }

  async #readShown(kind: ColorThemeKind): Promise<boolean> {
    this.#shown = ThemeSwitch.workbenchThemeOf(await this.#options.readWorkbench());
    return this.#shown.type === VsCodeThemeKind.of(kind).workbenchClass();
  }

  async #shows(kind: ColorThemeKind, waitMs: number): Promise<boolean> {
    const intervalMs = this.#options.intervalMs ?? DEFAULT_INTERVAL_MS;
    const until = Math.min(performance.now() + waitMs, this.#deadline);
    for (;;) {
      if (await this.#readShown(kind)) return true;
      if (performance.now() >= until) return false;
      await Poll.delay(intervalMs);
    }
  }

  async #showsAtDeadline(kind: ColorThemeKind): Promise<boolean> {
    await Poll.delay(Math.max(0, this.#deadline - performance.now()));
    return this.#readShown(kind);
  }

  #outcome(switched: boolean, how = "switched"): WorkbenchThemeSwitch {
    const written = this.#written;
    if (switched && written.length > 1) {
      this.#log(
        `${this.#options.theme.name}: the workbench ${how} ${ThemeSwitch.#seconds(this.#elapsed())} after the first write, on write ${written.length}`,
      );
    }
    return { switched, shown: this.#shown, written, ms: this.#elapsed() };
  }

  /** The failure of a switch that never happened: the theme requested and the one VS Code shows. */
  static missedThemeSwitch(
    theme: VsCodeColorTheme,
    outcome: WorkbenchThemeSwitch,
    names?: ReadonlyMap<string, string>,
  ): string {
    const retries =
      outcome.written.length > 1
        ? `, though the driver wrote the setting ${outcome.written.length} times (${outcome.written.join(", ")})`
        : "";
    return (
      `${theme.name}: the workbench never switched (no .${VsCodeThemeKind.of(theme.kind).workbenchClass()}): ` +
      `requested ${theme.name}, VS Code shows ${ThemeSwitch.describeWorkbenchTheme(outcome.shown, names)} after ${ThemeSwitch.#seconds(outcome.ms)}${retries}`
    );
  }
}
