import { afterEach, describe, expect, it, vi } from "vitest";
import { WebAppKeys, type WebAppKeyActions } from "./web-app-keys.js";

let keys: WebAppKeys | undefined;

function keysWith(overrides: Partial<WebAppKeyActions> = {}) {
  const actions = {
    open: vi.fn(),
    save: vi.fn(),
    replacement: { isOffered: vi.fn(() => false), takeBack: vi.fn() },
    canvasCanUndo: vi.fn(() => false),
    startScreenShown: vi.fn(() => false),
    ...overrides,
  };
  keys = new WebAppKeys(window, actions);
  return actions;
}

function press(init: KeyboardEventInit, target: EventTarget = document.body): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  keys?.detach();
  document.body.replaceChildren();
});

describe("WebAppKeys", () => {
  it("opens a file on Cmd/Ctrl+O and saves on Cmd/Ctrl+S, never the browser's own", () => {
    const actions = keysWith();

    expect(press({ key: "o", ctrlKey: true }).defaultPrevented).toBe(true);
    expect(press({ key: "S", metaKey: true }).defaultPrevented).toBe(true);

    expect(actions.open).toHaveBeenCalledOnce();
    expect(actions.save).toHaveBeenCalledOnce();
  });

  it("saves nothing on the start screen or for a held key", () => {
    const startScreen = keysWith({ startScreenShown: () => true });
    expect(press({ key: "s", ctrlKey: true }).defaultPrevented).toBe(true);
    expect(startScreen.save).not.toHaveBeenCalled();
    keys?.detach();

    const actions = keysWith();
    press({ key: "s", ctrlKey: true, repeat: true });
    expect(actions.save).not.toHaveBeenCalled();
  });

  it("commits a label being typed before it saves", () => {
    const actions = keysWith();
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();

    press({ key: "s", ctrlKey: true }, field);

    expect(document.activeElement).not.toBe(field);
    expect(actions.save).toHaveBeenCalledOnce();
  });

  it("leaves the focus in the field where the save commits what is typed itself", () => {
    const actions = keysWith({ saveCommitsTyping: true });
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();

    press({ key: "s", ctrlKey: true }, field);

    expect(document.activeElement).toBe(field);
    expect(actions.save).toHaveBeenCalledOnce();
  });

  it("saves before a field that keeps its keys from the page, where the file keys come first", () => {
    const actions = keysWith({ fileKeysBeforeCanvas: true });
    const field = document.createElement("textarea");
    field.addEventListener("keydown", (event) => event.stopPropagation());
    document.body.append(field);

    expect(press({ key: "s", metaKey: true }, field).defaultPrevented).toBe(true);
    press({ key: "o", ctrlKey: true });

    expect(actions.save).toHaveBeenCalledOnce();
    expect(actions.open).toHaveBeenCalledOnce();
    keys?.detach();
    press({ key: "o", ctrlKey: true });
    expect(actions.open).toHaveBeenCalledOnce();
  });

  it("leaves Shift, Alt and plain keys alone", () => {
    const actions = keysWith();

    expect(press({ key: "o", ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(press({ key: "o", ctrlKey: true, altKey: true }).defaultPrevented).toBe(false);
    expect(press({ key: "o" }).defaultPrevented).toBe(false);
    expect(actions.open).not.toHaveBeenCalled();
  });

  it("takes a replaced document back on Cmd/Ctrl+Z while the canvas has nothing to undo", () => {
    const replacement = { isOffered: vi.fn(() => true), takeBack: vi.fn() };
    keysWith({ replacement });

    expect(press({ key: "z", ctrlKey: true, code: "KeyZ" }).defaultPrevented).toBe(true);
    expect(replacement.takeBack).toHaveBeenCalledOnce();
  });

  it("leaves Cmd/Ctrl+Z to the canvas, a text field and redo", () => {
    const replacement = { isOffered: vi.fn(() => true), takeBack: vi.fn() };
    const canUndo = { value: true };
    keysWith({ replacement, canvasCanUndo: () => canUndo.value });
    press({ key: "z", ctrlKey: true, code: "KeyZ" });
    canUndo.value = false;
    press({ key: "z", ctrlKey: true, shiftKey: true, code: "KeyZ" });
    press({ key: "y", ctrlKey: true, code: "KeyY" });
    const field = document.createElement("textarea");
    document.body.append(field);
    press({ key: "z", ctrlKey: true, code: "KeyZ" }, field);

    expect(replacement.takeBack).not.toHaveBeenCalled();
  });

  it("listens no more once detached", () => {
    const actions = keysWith();
    keys?.detach();

    press({ key: "o", ctrlKey: true });
    expect(actions.open).not.toHaveBeenCalled();
  });
});
