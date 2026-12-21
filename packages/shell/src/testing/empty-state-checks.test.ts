import { describe, expect, it } from "vitest";
import type { MenuEntryFacts } from "./facts.js";
import type { RecordedKey } from "./page-tools.js";
import type { EmptyStateFacts } from "./web-facts.js";
import { StartScreenChecks } from "./empty-state-checks.js";

describe("the start screen (guide §8)", () => {
  const container = { width: 1280, height: 900 };
  const conforming = (): EmptyStateFacts => ({
    shown: true,
    card: {
      visible: true,
      box: { left: 440, top: 300, width: 400, height: 300 },
      tag: "section",
      labelledBy: "Demo Modeler",
    },
    komet: { tag: "img", alt: "", width: 64, height: 64 },
    heading: { tag: "h1", text: "Demo Modeler" },
    buttons: [
      { variant: "primary", name: "New diagram", height: 36, client: { x: 600, y: 520 } },
      { variant: "ghost", name: "Show example", height: 36, client: { x: 700, y: 520 } },
    ],
    hint: "Or drop a file here · Open a file… ⌘O",
    openLink: { name: "Open a file…", keyShortcuts: "Meta+O", chip: "⌘O", underlined: true },
    work: [
      { name: "menu", visibility: "hidden", visible: false },
      { name: "palette", visibility: "hidden", visible: false },
    ],
    canvasInert: true,
    legalVisible: true,
  });

  it("accepts the card of the guide", () => {
    expect(StartScreenChecks.of(conforming()).problems(container, "en")).toEqual([]);
  });

  const fileOpen: MenuEntryFacts = {
    name: "Open…",
    role: "menuitem",
    menuId: "open",
    disabled: false,
    group: "file",
    value: null,
    checked: null,
    icon: true,
    popup: null,
    keyShortcuts: "Meta+O",
    shortcut: "⌘O",
    danger: false,
  };

  it("wants the hint to end in a link to the File group's Open…, with its keys", () => {
    expect(StartScreenChecks.of(conforming()).openProblems(fileOpen, "en")).toEqual([]);
    expect(
      StartScreenChecks.of({ ...conforming(), openLink: null }).openProblems(undefined, "en"),
    ).toEqual([]);
    expect(
      StartScreenChecks.of({ ...conforming(), openLink: null }).openProblems(fileOpen, "en"),
    ).toEqual([
      "empty-state: the File group has Open…, but the hint does not end in a text link to it; on the start screen it is the keyboard's way to a file (guide §8)",
    ]);
    expect(
      StartScreenChecks.of({
        ...conforming(),
        openLink: { name: "Browse", keyShortcuts: null, chip: null, underlined: true },
      }).openProblems(fileOpen, "en"),
    ).toEqual([
      'empty-state: the hint ends in "Browse", expected the link "Open a file…" (guide §8)',
      'empty-state: "Browse" has no aria-keyshortcuts, expected "Meta+O" like the File group\'s Open…',
      'empty-state: "Browse" shows no shortcut chip, expected "⌘O" like the File group\'s Open… (guide §8)',
    ]);
    const german = {
      ...conforming(),
      openLink: { name: "Datei öffnen…", keyShortcuts: "Meta+O", chip: "⌘O", underlined: true },
    };
    expect(StartScreenChecks.of(german).openProblems(fileOpen, "de")).toEqual([]);
  });

  it("wants the link's aria-keyshortcuts to name keys, not characters", () => {
    const shifted = { ...fileOpen, shortcut: "⌘?", keyShortcuts: "Meta+?" };
    const link = { name: "Open a file…", keyShortcuts: "Meta+?", chip: "⌘?", underlined: true };
    expect(
      StartScreenChecks.of({ ...conforming(), openLink: link }).openProblems(shifted, "en"),
    ).toEqual([
      'empty-state: "Open a file…" has aria-keyshortcuts="Meta+?", which names the character "?", not a key; expected "Meta+Shift+/ Meta+Shift+ß" (guide §5.6)',
    ]);
    const ruledOut = { ...fileOpen, shortcut: "⌘@", keyShortcuts: null };
    const ruledOutLink = { ...link, keyShortcuts: null, chip: "⌘@" };
    expect(
      StartScreenChecks.of({ ...conforming(), openLink: ruledOutLink }).openProblems(
        ruledOut,
        "en",
      ),
    ).toEqual([
      'empty-state: "Open a file…" shows the shortcut "⌘@" on a character that needs AltGr or ⌥, sits on a dead key or is missing on the US or the German layout; guide §5.6 rules such a shortcut out',
    ]);
  });

  it("wants the link underlined at rest, as its colour alone barely parts it from the hint", () => {
    const plain = {
      ...conforming(),
      openLink: { name: "Open a file…", keyShortcuts: "Meta+O", chip: "⌘O", underlined: false },
    };
    expect(StartScreenChecks.of(plain).openProblems(fileOpen, "en")).toEqual([
      'empty-state: "Open a file…" is not underlined at rest; beside the hint\'s quiet text its colour alone does not mark it as a link (guide §3.5, §8, WCAG 1.4.1)',
    ]);
  });

  it("reports the card's attribute, centre, label, Komet, title, buttons and the work chrome", () => {
    const facts = conforming();
    facts.shown = false;
    facts.card = {
      ...facts.card!,
      box: { left: 430, top: 300, width: 400, height: 300 },
      labelledBy: null,
    };
    facts.komet = { tag: "img", alt: "Miragon", width: 48, height: 48 };
    facts.heading = { tag: "h3", text: "Demo Modeler" };
    facts.buttons = [
      { variant: "ghost", name: "Show example", height: 32, client: { x: 0, y: 0 } },
      { variant: "primary", name: "New diagram", height: 36, client: { x: 0, y: 0 } },
      { variant: null, name: "More", height: 36, client: { x: 0, y: 0 } },
    ];
    facts.work = [{ name: "palette", visibility: "visible", visible: true }];
    facts.canvasInert = false;
    facts.legalVisible = false;
    expect(StartScreenChecks.of(facts).problems(container, "en")).toEqual([
      'empty-state: the root lacks data-empty-state="shown" after show.emptyState',
      "empty-state: centerX is 630px, expected 640px (±1px)",
      "empty-state: the card is not labelled by its title (aria-labelledby)",
      'empty-state: the Komet has alt="Miragon"; it is decorative, alt="" (guide §8)',
      "empty-state: the Komet is 48 × 48px, expected 64 × 64 (guide §8)",
      "empty-state: the title is a <h3>, expected an <h1>",
      'empty-state: the first button "Show example" is ghost variant, expected the blue primary "New diagram" first (guide §8)',
      'empty-state: the second button "New diagram" is primary variant, expected the ghost "Show example" (guide §8)',
      "empty-state: 3 buttons on the card; exactly two actions (guide §8)",
      'empty-state: "Show example" is 32px high, expected 36px (guide §8)',
      'empty-state: the primary button reads "Show example", expected "New diagram" (guide §2)',
      'empty-state: the ghost button reads "New diagram", expected "Show example" (guide §2)',
      "empty-state: palette is visible behind the start screen; it hides the work chrome (guide §8)",
      "empty-state: the canvas slot is not inert behind the start screen; nothing else takes a click or the Tab (guide §8)",
      "empty-state: the legal line is not visible; a public page always shows it (guide §8)",
    ]);
  });

  it("compares the button names only in an English tool and reports a missing card or Komet", () => {
    const german = conforming();
    german.buttons = german.buttons.map((button) => ({ ...button, name: `${button.name} (de)` }));
    expect(StartScreenChecks.of(german).problems(container, "de")).toEqual([]);
    expect(StartScreenChecks.of({ ...conforming(), card: null }).problems(container, "en")).toEqual(
      ["empty-state: the card is not visible after show.emptyState"],
    );
    expect(
      StartScreenChecks.of({ ...conforming(), komet: null, heading: null, buttons: [] }).problems(
        container,
        "en",
      ),
    ).toEqual([
      "empty-state: no Komet <img> on the card (guide §2, §8)",
      "empty-state: the title is missing, expected an <h1>",
      'empty-state: no "New diagram" button on the card (guide §8)',
    ]);
  });

  it("lets Tab reach only the card and the legal links", () => {
    const stop = (owner: string, description = owner) => ({ owner, description });
    expect(
      StartScreenChecks.emptyStateTabProblems([
        stop("empty-state"),
        stop("empty-state"),
        stop("legal"),
        stop("body"),
      ]),
    ).toEqual([]);
    expect(
      StartScreenChecks.emptyStateTabProblems([
        stop("menu", "button.cd-shell-menu-trigger"),
        stop("canvas", "svg"),
      ]),
    ).toEqual([
      "empty-state: Tab reaches button.cd-shell-menu-trigger (menu) behind the start screen; only the card and the legal links take the focus (guide §8)",
      "empty-state: Tab reaches svg (canvas) behind the start screen; only the card and the legal links take the focus (guide §8)",
      "empty-state: Tab never reaches the card's buttons",
      "empty-state: Tab never reaches the legal links",
    ]);
  });

  it("leaves the chrome keys to the browser and without effect behind the card", () => {
    const key = (defaultPrevented: boolean): RecordedKey => ({
      key: "=",
      code: "Equal",
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented,
    });
    expect(
      StartScreenChecks.emptyStateKeyProblems("Control+Equal", 100, 100, [key(false)]),
    ).toEqual([]);
    expect(StartScreenChecks.emptyStateKeyProblems("Control+Equal", 100, 100, [])).toEqual([]);
    expect(StartScreenChecks.emptyStateKeyProblems("Control+Equal", 100, 135, [key(true)])).toEqual(
      [
        "empty-state: Control+Equal behind the start screen changed the zoom from 100% to 135%; the chrome keys zoom no diagram there",
        "empty-state: Control+Equal behind the start screen arrived prevented; with no diagram to zoom the browser keeps its page zoom (WCAG 1.4.4)",
      ],
    );
  });

  it("brings the chrome back after New diagram, with the focus on the canvas", () => {
    const after: EmptyStateFacts = {
      ...conforming(),
      shown: false,
      card: { ...conforming().card!, visible: false },
      work: [
        { name: "menu", visibility: "visible", visible: true },
        { name: "palette", visibility: "visible", visible: true },
        { name: "zoom", visibility: "visible", visible: true },
      ],
      canvasInert: false,
    };
    expect(
      StartScreenChecks.of(after).afterStartProblems({ owner: "canvas", description: "svg" }),
    ).toEqual([]);
    expect(
      StartScreenChecks.of({
        ...conforming(),
        work: [{ name: "zoom", visibility: "hidden", visible: false }],
      }).afterStartProblems({ owner: "body", description: "<body>" }),
    ).toEqual([
      'empty-state: after "New diagram" the root still carries data-empty-state="shown"',
      'empty-state: after "New diagram" the card still shows',
      'empty-state: after "New diagram" the zoom is still hidden',
      'empty-state: after "New diagram" the canvas slot is still inert',
      'empty-state: after "New diagram" the focus is on <body>, expected the canvas <svg> (API.md, Empty state)',
    ]);
  });
});
