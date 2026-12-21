import type {
  AppearanceRequest,
  AppearanceSurface,
  AppearanceTheme,
  CollaborativeModeler,
} from "../index.js";
import type { CaseOutcome, ConformanceCase, ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { attachedHosts } from "./hosts.js";
import { Violation, Verdict, JsonSnapshot, InteractionAfter, Attempt } from "./support.js";

const KNOWN_THEMES: readonly AppearanceTheme[] = ["light", "dark"];

/** a theme and a contrast no modeler knows, as an untyped host may send them */
const UNKNOWN_THEME = "sepia" as AppearanceTheme;

const UNKNOWN_CONTRAST = "maximal" as AppearanceRequest["contrast"];

/**
 * The appearance case: the colours follow the requested appearance, also over an interaction, and
 * the appearance is view state.
 */
class AppearanceCheck {
  readonly #harness: ConformanceHarness;
  readonly #kit: HarnessUnderTest;

  constructor(harness: ConformanceHarness) {
    this.#harness = harness;
    this.#kit = HarnessUnderTest.of(harness);
  }

  static #themesOf(appearance: AppearanceSurface, who: string): AppearanceTheme[] {
    const themes: unknown = appearance.themes;
    if (!Array.isArray(themes) || themes.length === 0) {
      Violation.raise(
        `${who}appearance.themes is ${JSON.stringify(themes)} — the themes the modeler can draw, a non-empty list`,
      );
    }
    if (new Set(themes).size !== themes.length) {
      Violation.raise(`${who}appearance.themes lists a theme twice: ${JSON.stringify(themes)}`);
    }
    const unknown = themes.filter((theme) => !KNOWN_THEMES.includes(theme as AppearanceTheme));
    if (unknown.length > 0) {
      Violation.raise(
        `${who}appearance.themes lists ${JSON.stringify(unknown)} — a theme is "light" or "dark"`,
      );
    }
    return [...(themes as AppearanceTheme[])];
  }

  static #describeRequest(request: AppearanceRequest): string {
    const contrast = request.contrast === undefined ? "" : `, contrast: "${request.contrast}"`;
    return `appearance.set({ theme: "${request.theme}"${contrast} })`;
  }

  /** every element in the host with its computed colours, once the colour transitions have run */
  static #paintedIn(host: HTMLElement): PaintedElement[] {
    // a transition shows the colour it starts from until it has run: a request draws its end
    const animations =
      typeof host.getAnimations === "function" ? host.getAnimations({ subtree: true }) : [];
    for (const animation of animations) {
      if ("transitionProperty" in animation) animation.finish();
    }
    const view = host.ownerDocument.defaultView ?? window;
    return [...host.querySelectorAll("*")].map((element) => {
      const style = view.getComputedStyle(element);
      return {
        element,
        colours: COLOUR_PROPERTIES.map((property) => style.getPropertyValue(property)),
      };
    });
  }

  static #describeElement(element: Element): string {
    const classes = (element.getAttribute("class") ?? "")
      .split(/\s+/)
      .filter((name) => name !== "")
      .slice(0, 3)
      .map((name) => `.${name}`)
      .join("");
    return `<${element.tagName.toLowerCase()}>${classes}`;
  }

  static #colourDifference(
    reference: PaintedElement[],
    painted: PaintedElement[],
  ): string | undefined {
    if (reference.length !== painted.length) {
      return `the host holds ${painted.length} elements, ${reference.length} in the reference`;
    }
    for (const [index, { element, colours }] of painted.entries()) {
      const expected = reference[index]?.colours ?? [];
      for (const [position, property] of COLOUR_PROPERTIES.entries()) {
        if (colours[position] !== expected[position]) {
          return `${AppearanceCheck.#describeElement(element)} has ${property} ${colours[position]}, the reference ${expected[position]}`;
        }
      }
    }
    return undefined;
  }

  #hostOfTheModeler(modeler: CollaborativeModeler, firstSerial: number): HTMLElement | string {
    const search = this.#kit.hostMadeSince(modeler, firstSerial, (host) => host.firstElementChild);
    switch (search.kind) {
      case "found":
        return search.mount.host;
      case "unnamed":
      case "outside":
        return "the canvas canvasElement() names lies in no attachedHost() — the computed colours were not compared";
    }
    return search.count === 0
      ? "create() mounted the modeler into no attachedHost() — the computed colours were not compared (mount into attachedHost())"
      : `create() filled ${search.count} attachedHost() elements — the kit cannot tell which one holds the modeler, so the computed colours were not compared`;
  }

  static #pageMode(theme: string | null, contrast: string | null): void {
    const root = document.documentElement;
    for (const [name, value] of [
      ["data-cd-theme", theme],
      ["data-cd-kontrast", contrast],
    ] as const) {
      if (value === null) root.removeAttribute(name);
      else root.setAttribute(name, value);
    }
  }

  /** a request for an unlisted theme on a page in the other mode holds across a re-import */
  async #requestHoldsAcrossAnImport(
    { modeler, appearance, host, lead }: ColourRun,
    unlisted: AppearanceTheme,
    other: AppearanceTheme,
    onThePage: string,
  ): Promise<void> {
    for (const contrast of ["normal", "high"] as const) {
      const request = { theme: unlisted, contrast };
      AppearanceCheck.#pageMode(other, "hoch");
      appearance.set(request);
      await this.#kit.importFirstText(modeler, "re-importing canonicalTexts[0] rejected");
      await this.#kit.settle();
      const reimported = AppearanceCheck.#paintedIn(host);
      AppearanceCheck.#pageMode(null, null);
      appearance.set({ theme: lead, contrast });
      const difference = AppearanceCheck.#colourDifference(
        AppearanceCheck.#paintedIn(host),
        reimported,
      );
      if (difference !== undefined) {
        Violation.raise(
          `after ${AppearanceCheck.#describeRequest(request)} and a re-import ${onThePage}, the modeler drew other colours than for ${AppearanceCheck.#describeRequest({ theme: lead, contrast })} on a page without data-cd-theme: ${difference} — a request holds across every later import`,
        );
      }
    }
  }

  /** every listed theme but the first draws other colours, and leaves the exports light */
  async #listedThemesDrawTheirOwn(
    { modeler, appearance, host, lead }: ColourRun,
    themes: readonly AppearanceTheme[],
  ): Promise<void> {
    const subject = ModelerUnderTest.of(modeler);
    for (const theme of themes.filter((listed) => listed !== lead)) {
      const doc = subject.exportOrFail("before a request for a listed theme");
      const image = this.#harness.exportImage
        ? await this.#harness.exportImage(modeler)
        : undefined;
      // the re-imports above drew the canvas anew, so its light reference is drawn again first
      appearance.set({ theme: lead, contrast: "normal" });
      const leadOnThisCanvas = AppearanceCheck.#paintedIn(host);
      appearance.set({ theme, contrast: "normal" });
      if (
        AppearanceCheck.#colourDifference(leadOnThisCanvas, AppearanceCheck.#paintedIn(host)) ===
        undefined
      ) {
        Violation.raise(
          `appearance.themes lists "${theme}", but ${AppearanceCheck.#describeRequest({ theme })} drew the colours of "${lead}" — a modeler draws every theme it lists`,
        );
      }
      if (subject.exportOrFail(`after ${AppearanceCheck.#describeRequest({ theme })}`) !== doc) {
        Violation.raise(
          `${AppearanceCheck.#describeRequest({ theme })} changed exportText() — exports are always light`,
        );
      }
      if (this.#harness.exportImage && (await this.#harness.exportImage(modeler)) !== image) {
        Violation.raise(
          `${AppearanceCheck.#describeRequest({ theme })} changed the image export — exports are always light`,
        );
      }
    }
  }

  /**
   * the appearance case's DOM half: the computed colours of everything in the modeler's
   * attachedHost(). The reference is a request for `themes[0]` on a page without `data-cd-theme`,
   * once per contrast; a request for a theme `themes` does not list, on a page in the other mode
   * with high contrast, must draw the reference of its contrast, also after a re-import. A listed
   * theme other than `themes[0]` must draw something else. Returns why the colours were not
   * compared
   */
  async #coloursFollowTheRequest(themes: AppearanceTheme[]): Promise<string | undefined> {
    if (typeof document === "undefined") {
      return "no DOM — the computed colours were not compared (run the kit in a browser, the modeler mounted into attachedHost())";
    }
    const root = document.documentElement;
    const page = {
      theme: root.getAttribute("data-cd-theme"),
      contrast: root.getAttribute("data-cd-kontrast"),
    };
    const firstSerial = attachedHosts.nextSerial();
    const modeler = await this.#harness.create();
    try {
      const appearance = modeler.appearance;
      if (!appearance) Violation.raise("the appearance surface went away on a second instance");
      const host = this.#hostOfTheModeler(modeler, firstSerial);
      if (typeof host === "string") return host;
      const [lead = "light"] = themes;
      const other: AppearanceTheme = lead === "light" ? "dark" : "light";
      AppearanceCheck.#pageMode(null, null);
      await this.#kit.importFirstText(modeler);
      await this.#kit.settle();
      const paintedFor = (contrast: "normal" | "high"): PaintedElement[] => {
        appearance.set({ theme: lead, contrast });
        return AppearanceCheck.#paintedIn(host);
      };
      const reference = { normal: paintedFor("normal"), high: paintedFor("high") };
      const expectReference = (contrast: "normal" | "high", when: string): void => {
        const difference = AppearanceCheck.#colourDifference(
          reference[contrast],
          AppearanceCheck.#paintedIn(host),
        );
        if (difference !== undefined) {
          Violation.raise(
            `${when}, the modeler drew other colours than for ${AppearanceCheck.#describeRequest({ theme: lead, contrast })} on a page without data-cd-theme: ${difference} — a theme themes does not list draws themes[0], and the request's contrast holds, whatever mode the page shows`,
          );
        }
      };
      AppearanceCheck.#pageMode(other, "hoch");
      const onThePage = `on a page in the other mode (data-cd-theme="${other}" and data-cd-kontrast="hoch" on <html>)`;
      const unlisted = [...KNOWN_THEMES.filter((theme) => !themes.includes(theme)), UNKNOWN_THEME];
      for (const theme of unlisted) {
        for (const contrast of ["normal", "high"] as const) {
          const request = { theme, contrast };
          appearance.set(request);
          expectReference(
            contrast,
            `after ${AppearanceCheck.#describeRequest(request)} ${onThePage}`,
          );
        }
      }
      // a re-import draws the canvas anew, so the reference for it is drawn again afterwards, on
      // the same elements
      await this.#requestHoldsAcrossAnImport(
        { modeler, appearance, host, lead },
        unlisted[0] ?? UNKNOWN_THEME,
        other,
        onThePage,
      );
      AppearanceCheck.#pageMode(null, null);
      await this.#listedThemesDrawTheirOwn({ modeler, appearance, host, lead }, themes);
      return undefined;
    } finally {
      AppearanceCheck.#pageMode(page.theme, page.contrast);
      modeler.destroy();
    }
  }

  async #appearanceOverAnInteraction(
    modeler: CollaborativeModeler,
    appearance: AppearanceSurface,
    themes: AppearanceTheme[],
  ): Promise<string | undefined> {
    const subject = ModelerUnderTest.of(modeler);
    const openInteraction = this.#harness.openInteraction;
    if (!openInteraction) return undefined;
    const request: AppearanceRequest = { theme: themes[0] ?? "light", contrast: "high" };
    await this.#kit.importFirstText(modeler, "re-importing canonicalTexts[0] rejected");
    appearance.set({ theme: request.theme, contrast: "normal" });
    const doc = subject.exportOrFail("after importing canonicalTexts[0]");
    let committed: string | undefined;
    if (this.#harness.commitInteraction) {
      await openInteraction(modeler);
      await this.#kit.settle();
      await this.#harness.commitInteraction(modeler);
      await this.#kit.settle();
      committed = subject.exportOrFail("after committing the interaction");
      await this.#kit.importFirstText(
        modeler,
        "re-importing canonicalTexts[0] after the commit rejected",
      );
    }
    await openInteraction(modeler);
    await this.#kit.settle();
    const opened = this.#harness.interactionState?.(modeler);
    const { calls } = await this.#kit.changeEvents(modeler, () => appearance.set(request));
    if (
      calls > 0 ||
      subject.exportOrFail(
        `after ${AppearanceCheck.#describeRequest(request)} over an open interaction`,
      ) !== doc
    ) {
      Violation.raise(
        `${AppearanceCheck.#describeRequest(request)} over an open interaction committed it${calls > 0 ? ` (onContentChanged ${calls}x)` : ""} — like a host's view change, a request never commits an interaction in progress`,
      );
    }
    const after = this.#harness.interactionState?.(modeler);
    if (opened !== undefined && !new InteractionAfter(after).keeps(opened)) {
      return `an interaction on '${opened.elementId}' did not survive ${AppearanceCheck.#describeRequest(request)} (the request ${new InteractionAfter(after).leftOpen()}) — RECOMMENDED: keep it open with its typed input, so the user's commit afterwards writes what it would have written without the request`;
    }
    if (this.#harness.commitInteraction && committed !== undefined && committed !== doc) {
      await this.#harness.commitInteraction(modeler);
      await this.#kit.settle();
      const out = subject.exportOrFail(
        `after committing the interaction after ${AppearanceCheck.#describeRequest(request)}`,
      );
      if (out !== committed) {
        return `committing an interaction after ${AppearanceCheck.#describeRequest(request)} wrote another document than committing it without one — RECOMMENDED: keep it open with its typed input across a request:\n--- committed without a request\n${committed}\n--- committed after the request\n${out}`;
      }
    }
    return undefined;
  }

  /**
   * the themes, alike on two reads, on another instance and on the viewer; the viewers' gaps the
   * case could not compare. The instances it creates go into `others`, which the case destroys
   */
  async #themesAlike(
    appearance: AppearanceSurface,
    others: CollaborativeModeler[],
  ): Promise<{ themes: AppearanceTheme[]; unverified: string[] }> {
    const themes = AppearanceCheck.#themesOf(appearance, "");
    if (
      !new JsonSnapshot(AppearanceCheck.#themesOf(appearance, "a second read of ")).sameAs(themes)
    ) {
      Violation.raise(
        "appearance.themes changed between two reads — it is fixed before the modeler runs",
      );
    }
    const unverified: string[] = [];
    const another = await this.#harness.create();
    others.push(another);
    if (
      !another.appearance ||
      !new JsonSnapshot(
        AppearanceCheck.#themesOf(another.appearance, "another instance's "),
      ).sameAs(themes)
    ) {
      Violation.raise(
        "another instance of the modeler reports other appearance.themes — they are the same on every instance",
      );
    }
    if (this.#harness.createReadonly) {
      const viewer = await this.#harness.createReadonly();
      others.push(viewer);
      if (viewer.appearance) {
        if (
          !new JsonSnapshot(AppearanceCheck.#themesOf(viewer.appearance, "the viewer's ")).sameAs(
            themes,
          )
        ) {
          Violation.raise(
            "the viewer reports other appearance.themes than the modeler — they are the same on the viewer",
          );
        }
      } else {
        unverified.push("the viewer exposes no appearance surface — its themes were not compared");
      }
    } else {
      unverified.push("createReadonly is undefined — the viewer's themes were not compared");
    }
    return { themes, unverified };
  }

  /** every request, known or not, leaves the document, the exports, the view and the selection */
  async #requestsLeaveAllElse(
    modeler: CollaborativeModeler,
    appearance: AppearanceSurface,
    lead: AppearanceTheme,
  ): Promise<void> {
    const subject = ModelerUnderTest.of(modeler);
    const doc = subject.exportOrFail("after a user mutation");
    const image = this.#harness.exportImage ? await this.#harness.exportImage(modeler) : undefined;
    const view = modeler.getViewState();
    const selection = subject.selection();
    const requests: AppearanceRequest[] = [
      { theme: "light" },
      { theme: "dark" },
      { theme: "light", contrast: "high" },
      { theme: "dark", contrast: "high" },
      { theme: UNKNOWN_THEME },
      { theme: lead, contrast: UNKNOWN_CONTRAST },
      { theme: lead, contrast: "normal" },
    ];
    for (const request of requests) {
      const what = AppearanceCheck.#describeRequest(request);
      let thrown: string | undefined;
      const { calls } = await this.#kit.changeEvents(modeler, async () => {
        thrown = await new Attempt(() => appearance.set(request)).error();
      });
      if (thrown !== undefined) Violation.raise(`${what} threw: ${thrown} — set never throws`);
      if (calls > 0) {
        Violation.raise(
          `${what} fired onContentChanged ${calls}x — the appearance is view state, never document (L3)`,
        );
      }
      if (subject.exportOrFail(`after ${what}`) !== doc)
        Violation.raise(`${what} changed exportText()`);
      if (this.#harness.exportImage && (await this.#harness.exportImage(modeler)) !== image) {
        Violation.raise(
          `${what} changed the image export — exports are always light, whatever the modeler draws`,
        );
      }
      if (!new JsonSnapshot(modeler.getViewState()).sameAs(view))
        Violation.raise(`${what} changed the view state`);
      if (subject.selection() !== selection) Violation.raise(`${what} changed the selection`);
    }
  }

  /** every rule but the keep-open of an interaction is stated by the contract, so each one fails */
  async appearanceIsViewState(): Promise<CaseOutcome> {
    const others: CollaborativeModeler[] = [];
    const modeler = await this.#harness.create();
    const subject = ModelerUnderTest.of(modeler);
    try {
      const appearance = modeler.appearance;
      if (!appearance) {
        return {
          skipped: "the modeler exposes no appearance surface (optional, 1.5) — nothing to verify",
        };
      }
      const { themes, unverified } = await this.#themesAlike(appearance, others);
      const lead = themes[0] ?? "light";
      const beforeImport = await new Attempt(() => appearance.set({ theme: lead })).error();
      if (beforeImport !== undefined) {
        Violation.raise(
          `${AppearanceCheck.#describeRequest({ theme: lead })} threw before the first import: ${beforeImport}`,
        );
      }
      await this.#kit.importFirstText(modeler);
      const imported = subject.exportOrFail("after importing canonicalTexts[0]");
      await this.#harness.mutate(modeler);
      await this.#kit.settle();
      const revealed = modeler.elements?.list()[0]?.id;
      if (revealed !== undefined) modeler.elements?.reveal(revealed);
      if (this.#harness.viewState !== undefined) modeler.setViewState(this.#harness.viewState);
      await this.#kit.settle();
      await this.#requestsLeaveAllElse(modeler, appearance, lead);
      if (this.#harness.undo) {
        await this.#harness.undo(modeler);
        await this.#kit.settle();
        if (subject.exportOrFail("after an undo that followed the requests") !== imported) {
          Violation.raise(
            "an undo after the appearance requests did not undo the user mutation before them — the requests changed the undo history",
          );
        }
      }
      if (!this.#harness.exportImage) {
        unverified.push(
          "exportImage is undefined — that the image export stays byte-identical was not verified",
        );
      }
      const advice = await this.#appearanceOverAnInteraction(modeler, appearance, themes);
      if (!this.#harness.openInteraction) {
        unverified.push(
          "openInteraction is undefined — that a request never commits an open interaction was not verified",
        );
      }
      const colourGap = await this.#coloursFollowTheRequest(themes);
      if (colourGap !== undefined) unverified.push(colourGap);
      return new Verdict(unverified).advised(advice);
    } finally {
      modeler.destroy();
      for (const other of others) other.destroy();
    }
  }
}

const COLOUR_PROPERTIES = [
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "text-decoration-color",
  "fill",
  "stroke",
  "stop-color",
  "flood-color",
  "box-shadow",
] as const;

/** The modeler whose colours the appearance case compares, in the host it was mounted into. */
interface ColourRun {
  readonly modeler: CollaborativeModeler;
  readonly appearance: AppearanceSurface;
  readonly host: HTMLElement;
  /** themes[0]: what a request for a theme the modeler does not list draws */
  readonly lead: AppearanceTheme;
}

interface PaintedElement {
  element: Element;
  colours: string[];
}

export const appearanceCase: ConformanceCase = {
  name: "appearance (when present, 1.5): a theme is view state, and a theme the modeler does not list draws themes[0], whatever mode the page shows",
  run: (harness) => new AppearanceCheck(harness).appearanceIsViewState(),
};
