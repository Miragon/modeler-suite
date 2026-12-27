import { describe, expect, it } from "vitest";

import * as extension from "./extension/index.js";
import { ShellAppearance, type Appearance } from "../core/index.js";
import {
  APPEARANCE_MESSAGE_TYPE,
  PRESENCE_PEERS_MESSAGE_TYPE,
  PRESENCE_PUBLISH_MESSAGE_TYPE,
  isAppearanceMessage,
  isTypedMessage,
  type AppearanceMessage,
} from "./protocol.js";
import * as webview from "./webview/index.js";

/** The message the theme bridge posts. */
function appearanceMessage(appearance: Appearance): AppearanceMessage {
  return { type: APPEARANCE_MESSAGE_TYPE, appearance: ShellAppearance.of(appearance).plain() };
}
describe("the appearance message", () => {
  it("wraps the appearance under the shell's message type", () => {
    expect(APPEARANCE_MESSAGE_TYPE).toBe("modelerShell.appearance");
    expect(appearanceMessage({ theme: "dark", kontrast: "hoch" })).toEqual({
      type: "modelerShell.appearance",
      appearance: { theme: "dark", kontrast: "hoch" },
    });
  });

  it("carries no kontrast key without high contrast, so it survives JSON unchanged", () => {
    const sent = appearanceMessage({ theme: "light", kontrast: undefined });
    expect(Object.keys(sent.appearance)).toEqual(["theme"]);
    expect(JSON.parse(JSON.stringify(sent))).toEqual(sent);
  });

  it("copies the appearance", () => {
    const appearance = { theme: "light" as const };
    expect(appearanceMessage(appearance).appearance).not.toBe(appearance);
  });
});

describe("isAppearanceMessage", () => {
  it("accepts what appearanceMessage builds", () => {
    expect(isAppearanceMessage(appearanceMessage({ theme: "light" }))).toBe(true);
    expect(isAppearanceMessage(appearanceMessage({ theme: "dark" }))).toBe(true);
    expect(isAppearanceMessage(appearanceMessage({ theme: "light", kontrast: "hoch" }))).toBe(true);
    expect(
      isAppearanceMessage(JSON.parse(JSON.stringify(appearanceMessage({ theme: "dark" })))),
    ).toBe(true);
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["a string", "modelerShell.appearance"],
    ["an array", [APPEARANCE_MESSAGE_TYPE, { theme: "light" }]],
    ["another message", { type: "command", name: "fitView" }],
    ["a message without appearance", { type: APPEARANCE_MESSAGE_TYPE }],
    ["a null appearance", { type: APPEARANCE_MESSAGE_TYPE, appearance: null }],
    ["an unknown theme", { type: APPEARANCE_MESSAGE_TYPE, appearance: { theme: "system" } }],
    ["a missing theme", { type: APPEARANCE_MESSAGE_TYPE, appearance: { kontrast: "hoch" } }],
    [
      "an unknown kontrast",
      { type: APPEARANCE_MESSAGE_TYPE, appearance: { theme: "light", kontrast: "high" } },
    ],
  ])("rejects %s", (_name, value) => {
    expect(isAppearanceMessage(value)).toBe(false);
  });
});

describe("shared protocol", () => {
  it("is the same in the extension and the webview entry", () => {
    expect(extension.APPEARANCE_MESSAGE_TYPE).toBe(webview.APPEARANCE_MESSAGE_TYPE);
    expect(extension.isAppearanceMessage).toBe(webview.isAppearanceMessage);
    expect(extension.PRESENCE_PEERS_MESSAGE_TYPE).toBe(webview.PRESENCE_PEERS_MESSAGE_TYPE);
    expect(extension.PRESENCE_PUBLISH_MESSAGE_TYPE).toBe(webview.PRESENCE_PUBLISH_MESSAGE_TYPE);
  });
});

describe("presence messages", () => {
  it("have names of their own, apart from the document's messages", () => {
    expect(PRESENCE_PEERS_MESSAGE_TYPE).toBe("presence.peers");
    expect(PRESENCE_PUBLISH_MESSAGE_TYPE).toBe("presence.publish");
    const documentTypes = ["ready", "init", "update", "edit", "problems", "command"];
    expect(documentTypes).not.toContain(PRESENCE_PEERS_MESSAGE_TYPE);
    expect(documentTypes).not.toContain(PRESENCE_PUBLISH_MESSAGE_TYPE);
  });

  it("survive JSON as typed messages, a withdrawal included", () => {
    const messages = [
      { type: PRESENCE_PEERS_MESSAGE_TYPE, peers: [] },
      { type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: { selection: ["a"], cursor: { x: 1, y: 2 } } },
      { type: PRESENCE_PUBLISH_MESSAGE_TYPE, canvas: null },
    ];
    for (const message of messages) {
      const sent: unknown = JSON.parse(JSON.stringify(message));
      expect(sent).toEqual(message);
      expect(isTypedMessage(sent)).toBe(true);
    }
  });
});
