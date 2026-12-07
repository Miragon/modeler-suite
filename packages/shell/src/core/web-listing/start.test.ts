import { Script, createContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { PRERENDERED_ATTRIBUTE, webStartMarkup, webStartScript } from "./start.js";

const options = {
  title: "Wardley Maps Modeler",
  text: "See where your strategy should move.",
  komet: "/miragon-komet-blau.svg",
  showExample: true,
  dropZone: true,
  dropHint: "Or drop a .wmap, .owm, or .json file here",
  openFile: { shortcut: true },
  storedDocumentKeys: ["wardley:document"],
};

describe("webStartMarkup", () => {
  it("writes the start card with its heading, text, buttons and hint inside the wrapper", () => {
    const markup = webStartMarkup(options);
    expect(markup).toMatch(
      new RegExp(`^<div class="cd-shell" data-cd-shell-host="web" ${PRERENDERED_ATTRIBUTE}>`),
    );
    expect(markup).toContain(
      `<h1 class="cd-shell-empty-state-title" id="cd-shell-prerendered-title">Wardley Maps Modeler</h1>`,
    );
    expect(markup).toContain(
      `<p class="cd-shell-empty-state-text">See where your strategy should move.</p>`,
    );
    expect(markup).toContain(`data-variant="primary">New diagram</button>`);
    expect(markup).toContain(`data-variant="ghost">Show example</button>`);
    expect(markup).toContain(
      `Or drop a .wmap, .owm, or .json file here <span aria-hidden="true">·</span>`,
    );
    expect(markup).toContain(`data-mac="⌘O">Ctrl+O</kbd>`);
    expect(markup.trimEnd()).toMatch(/<\/script>\n<\/div>$/);
  });

  it("leaves out what the app does not offer, and escapes every text", () => {
    const markup = webStartMarkup({
      ...options,
      title: `<Maps> & "more"`,
      showExample: false,
      dropZone: true,
      openFile: undefined,
      dropHint: undefined,
    });
    expect(markup).toContain(`>&lt;Maps&gt; &amp; &quot;more&quot;</h1>`);
    expect(markup).not.toContain("Show example");
    expect(markup).not.toContain("<kbd");
    expect(markup).toContain(`<p class="cd-shell-empty-state-hint">Or drop a file here</p>`);
  });
});

interface FakeElement {
  hidden: boolean;
  textContent: string;
  attributes: Record<string, string>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
}

const fakeElement = (attributes: Record<string, string>, textContent = ""): FakeElement => ({
  hidden: false,
  textContent,
  attributes,
  getAttribute: (name) => attributes[name] ?? null,
  setAttribute(name, value) {
    attributes[name] = value;
  },
});

/** Runs the script against a page of fakes; resolves with the card, its chip and its link. */
function runStartScript({
  hash = "",
  stored = {},
  platform = "Linux x86_64",
  storage = true,
}: {
  hash?: string;
  stored?: Record<string, string>;
  platform?: string;
  storage?: boolean;
}) {
  const key = fakeElement({ "data-mac": "⌘O" }, "Ctrl+O");
  const open = fakeElement({ "aria-keyshortcuts": "Control+O", "data-mac-keyshortcuts": "Meta+O" });
  const card = {
    ...fakeElement({}),
    querySelector: (selector: string) => (selector.startsWith("kbd") ? key : open),
  };
  const localStorage = {
    getItem(name: string) {
      if (!storage) throw new Error("blocked");
      return stored[name] ?? null;
    },
  };
  const context = createContext({
    document: { querySelector: () => card },
    location: { hash },
    navigator: { platform },
    window: { localStorage },
  });
  new Script(webStartScript(["wardley:document"])).runInContext(context);
  return { card, key, open };
}

describe("webStartScript", () => {
  it("leaves the card for a fresh visit", () => {
    expect(runStartScript({}).card.hidden).toBe(false);
    expect(runStartScript({ hash: "#about" }).card.hidden).toBe(false);
    expect(runStartScript({ storage: false }).card.hidden).toBe(false);
  });

  it("hides the card for a document in the address or in storage", () => {
    expect(runStartScript({ hash: "#mz=abc" }).card.hidden).toBe(true);
    expect(runStartScript({ stored: { "wardley:document": "title Tea" } }).card.hidden).toBe(true);
  });

  it("spells the Open shortcut for a Mac", () => {
    const { key, open } = runStartScript({ platform: "MacIntel" });
    expect(key.textContent).toBe("⌘O");
    expect(open.attributes["aria-keyshortcuts"]).toBe("Meta+O");
    expect(runStartScript({}).key.textContent).toBe("Ctrl+O");
  });
});
