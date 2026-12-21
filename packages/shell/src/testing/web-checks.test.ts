import { describe, expect, it } from "vitest";
import type { MenuEntryFacts } from "./facts.js";
import type { ModeChange } from "./page-tools.js";
import { PageLanguage, WebMenuEntries, WebModeCheck, ModeChanges } from "./web-checks.js";
import type { WebModeFacts } from "./web-facts.js";

describe("menu groups of the web app", () => {
  const entry = (
    group: string,
    menuId: string,
    name: string,
    extra: Partial<MenuEntryFacts> = {},
  ): MenuEntryFacts => ({
    name,
    role: "menuitem",
    menuId,
    disabled: false,
    group,
    value: null,
    checked: null,
    icon: false,
    popup: null,
    keyShortcuts: null,
    shortcut: null,
    danger: false,
    ...extra,
  });
  const radio = (value: string, checked: boolean) =>
    entry("appearance", "appearance", value, {
      role: "menuitemradio",
      value,
      checked: String(checked),
    });
  const file = [
    entry("file", "new-diagram", "New diagram", { icon: true }),
    entry("file", "open", "Open…", { icon: true }),
    entry("file", "show-example", "Show example"),
    entry("file", "import", "Import…", { icon: true }),
  ];
  const model = entry("model", "level", "Big picture", { role: "menuitemradio", checked: "true" });
  const exported = entry("export", "export-png", "Export as PNG", { icon: true });
  const help = entry("help", "shortcuts", "Keyboard shortcuts…", { icon: true });
  const appearance = [radio("system", true), radio("light", false), radio("dark", false)];

  it("accepts File, Model, Export, Appearance and Help in this order", () => {
    expect(
      new WebMenuEntries([...file, model, exported, help]).groupProblems("web", ["light"]),
    ).toEqual([]);
    expect(
      new WebMenuEntries([...file, model, exported, ...appearance, help]).groupProblems("web", [
        "light",
        "dark",
      ]),
    ).toEqual([]);
    expect(new WebMenuEntries([file[0]!, file[2]!]).groupProblems("web", ["light"])).toEqual([]);
  });

  it("reports groups out of order, unknown File ids, the File order and icons", () => {
    expect(new WebMenuEntries([model, ...file, exported]).groupProblems("web", ["light"])).toEqual([
      "menu: the groups stand in the order model, file, export; expected File, Model, Export, Appearance, Help (guide §5.4)",
    ]);
    expect(
      new WebMenuEntries([
        entry("file", "open", "Open…"),
        entry("file", "new-diagram", "New diagram", { icon: true }),
        entry("file", "show-example", "Show example", { icon: true }),
        entry("file", "save", "Save", { role: "menuitemcheckbox" }),
      ]).groupProblems("web", ["light"]),
    ).toEqual([
      'menu: File entry "Open…" has no icon (guide §5.4)',
      'menu: File entry "Show example" carries an icon; the guide gives show-example none (guide §5.14)',
      'menu: File entry "Save" has data-menu-id "save"; the shell builds the File group from new-diagram, open, show-example, import',
    ]);
    expect(new WebMenuEntries([file[1]!, file[0]!]).groupProblems("web", ["light"])).toEqual([
      "menu: the File group reads open, new-diagram; expected the order new-diagram, open (guide §5.4)",
    ]);
    expect(
      new WebMenuEntries([
        entry("file", "open", "Open…", { icon: true, role: "menuitemradio" }),
      ]).groupProblems("web", ["light"]),
    ).toEqual(['menu: File entry "Open…" is a menuitemradio, expected a menuitem']);
  });

  it("wants the Appearance group of a dark-capable modeler with System, Light and Dark", () => {
    expect(new WebMenuEntries([...file, help]).groupProblems("web", ["light", "dark"])).toEqual([
      "menu: a dark-capable modeler shows no Appearance group (guide §5.4, §13.3)",
    ]);
    expect(
      new WebMenuEntries([
        radio("light", true),
        radio("dark", false),
        entry("appearance", "mode", "System", { value: "system" }),
      ]).groupProblems("web", ["light", "dark"]),
    ).toEqual([
      "menu: the Appearance options are light, dark, system; expected system, light, dark (guide §13.3)",
      'menu: Appearance option "System" is a menuitem in "mode"; expected a menuitemradio of the radio group "appearance"',
      'menu: the Appearance group checks light; expected "system" (aria-checked, guide §12)',
    ]);
    expect(new WebMenuEntries(appearance).appearanceChoiceProblems("dark")).toEqual([
      'menu: the Appearance group checks system; expected "dark" (aria-checked, guide §12)',
    ]);
    expect(
      new WebMenuEntries([radio("system", false), radio("dark", false)]).appearanceChoiceProblems(
        "system",
      ),
    ).toEqual([
      'menu: the Appearance group checks nothing; expected "system" (aria-checked, guide §12)',
    ]);
  });

  it("keeps File and Appearance out of the IDE and embedded hosts, Appearance out of a light-only modeler", () => {
    expect(
      new WebMenuEntries([...file, model, ...appearance]).groupProblems("ide", ["light", "dark"]),
    ).toEqual([
      "menu: the ide host shows a File group; its file actions are native (guide §13.5)",
      "menu: the ide host shows an Appearance group; its file actions are native (guide §13.5)",
    ]);
    expect(new WebMenuEntries([file[0]!]).groupProblems("embedded", ["light"])).toEqual([
      "menu: the embedded host shows a File group; the host owns file and mode (guide §5.2)",
    ]);
    expect(new WebMenuEntries([...file, ...appearance]).lightOnlyProblems(["light"])).toEqual([
      "menu: a light-only modeler shows the Appearance group; it comes with dark (guide §13.3)",
    ]);
    expect(
      new WebMenuEntries([...file, ...appearance]).lightOnlyProblems(["light", "dark"]),
    ).toEqual([]);
    expect(new WebMenuEntries(file).lightOnlyProblems(["light"])).toEqual([]);
  });
});

describe("the web app's mode (guide §13.3)", () => {
  const colors = { light: "#335DE5", dark: "#1D1D1D" };
  const system = (): WebModeFacts => ({
    theme: "system",
    kontrast: null,
    colorScheme: "light dark",
    themeColors: [
      { content: "#335DE5", media: "(prefers-color-scheme: light)" },
      { content: "#1D1D1D", media: "(prefers-color-scheme: dark)" },
    ],
    stored: null,
    storageBlocked: false,
    noTransition: false,
  });

  it("wants one theme-color without media in a light-only app", () => {
    const light: WebModeFacts = {
      ...system(),
      theme: "light",
      colorScheme: null,
      themeColors: [{ content: "#335DE5", media: null }],
    };
    expect(new WebModeCheck(light).problems(["light"], "system", undefined)).toEqual([]);
    expect(
      new WebModeCheck({ ...system(), colorScheme: "light dark" }).problems(
        ["light"],
        "system",
        undefined,
      ),
    ).toEqual([
      "mode: a light-only web app carries one theme-color without media (guide §13.3); found #335DE5 ((prefers-color-scheme: light)), #1D1D1D ((prefers-color-scheme: dark))",
      'mode: a light-only web app declares color-scheme "light dark"',
    ]);
  });

  it("checks color-scheme, the stored choice and both theme-colors of a dark-capable app", () => {
    expect(new WebModeCheck(system()).problems(["light", "dark"], "system", colors)).toEqual([]);
    const dark: WebModeFacts = {
      ...system(),
      theme: "dark",
      colorScheme: "dark",
      themeColors: system().themeColors.map((meta) => ({ ...meta, content: "#1D1D1D" })),
      stored: "dark",
    };
    expect(new WebModeCheck(dark).problems(["light", "dark"], "dark", colors)).toEqual([]);
    expect(new WebModeCheck(system()).problems(["light", "dark"], "dark", colors)).toEqual([
      'mode: with Dark <meta name="color-scheme"> reads "light dark", expected "dark" (guide §13.3)',
      'mode: with Dark localStorage holds miragon.darstellung=(none), expected "dark" (guide §13.3)',
      "mode: with Dark the theme-color metas read #335DE5 (light) and #1D1D1D (dark), expected #1D1D1D and #1D1D1D (guide §13.3)",
    ]);
    expect(new WebModeCheck(dark).problems(["light", "dark"], "system", colors)).toEqual([
      'mode: with System <meta name="color-scheme"> reads "dark", expected "light dark" (guide §13.3)',
      'mode: with System localStorage keeps miragon.darstellung="dark"; System removes the entry (guide §13.3)',
      "mode: with System the theme-color metas read #1D1D1D (light) and #1D1D1D (dark), expected #335DE5 and #1D1D1D (guide §13.3)",
    ]);
    expect(
      new WebModeCheck({
        ...system(),
        storageBlocked: true,
        stored: null,
        themeColors: [],
      }).problems(["light", "dark"], "light", colors),
    ).toEqual([
      'mode: with Light <meta name="color-scheme"> reads "light dark", expected "light" (guide §13.3)',
      "mode: a dark-capable web app carries two theme-color metas, one per prefers-color-scheme (guide §13.3)",
    ]);
  });

  it("switches everything in one frame with transitions off", () => {
    const change = (
      part: ModeChange["part"],
      frame: number,
      value: string | null = "x",
    ): ModeChange => ({
      part,
      value,
      frame,
    });
    expect(
      new ModeChanges([
        change("no-transition", 3, "on"),
        change("theme", 3),
        change("color-scheme", 3),
        change("theme-color", 3),
        change("no-transition", 5, "off"),
      ]).problems("Dark"),
    ).toEqual([]);
    expect(
      new ModeChanges([change("theme", 3), change("theme-color", 5)]).problems("Dark"),
    ).toEqual([
      "mode: choosing Dark changed theme in frame 3, theme-color in frame 5; one frame for all of them (guide §13.3)",
      "mode: choosing Dark switched without cd-shell-no-transition on <html> in that frame (guide §7: no colour fades)",
    ]);
    expect(new ModeChanges([change("no-transition", 1, "on")]).problems("Light")).toEqual([
      "mode: choosing Light changed nothing on <html> or its meta tags",
    ]);
  });

  it("speaks English for en and its regions only", () => {
    expect([
      new PageLanguage("en").speaksEnglish(),
      new PageLanguage("en-GB").speaksEnglish(),
      new PageLanguage("de").speaksEnglish(),
      new PageLanguage("").speaksEnglish(),
    ]).toEqual([true, true, false, false]);
  });
});
