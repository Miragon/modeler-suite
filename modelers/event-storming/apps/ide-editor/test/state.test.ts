import { describe, expect, it } from "vitest";
import { ShellStateStore, vsCodeEditorHost } from "@miragon/modeler-shell/vscode/webview";
import { TypeCaptionsState } from "../src/state.js";

function stateApi(initial: unknown) {
  let state = initial;
  return {
    getState: () => state,
    setState: (next: unknown) => {
      state = next;
    },
    postMessage: () => undefined,
  };
}

/** The editor reads and writes its own keys through the host's state, here VS Code's. */
const editorState = (api: ReturnType<typeof stateApi>) => vsCodeEditorHost({}, api).state;

const VIEW = { viewbox: { x: 1, y: 2, width: 300, height: 200 }, userMoved: true };

describe("webview state", () => {
  it("keeps the type captions at the top-level key next to the shell state", () => {
    const api = stateApi(undefined);

    ShellStateStore.of(api).write({ view: VIEW });
    new TypeCaptionsState(editorState(api)).write(false);

    expect(api.getState()).toEqual({ modelerShell: { view: VIEW }, typeCaptionsVisible: false });
    expect(ShellStateStore.of(api).read().view).toEqual(VIEW);
    expect(new TypeCaptionsState(editorState(api)).read()).toBe(false);
  });

  it("survives a later write of the shell", () => {
    const api = stateApi(undefined);

    new TypeCaptionsState(editorState(api)).write(false);
    ShellStateStore.of(api).write({ view: VIEW });

    expect(new TypeCaptionsState(editorState(api)).read()).toBe(false);
  });

  it("reads nothing from a missing or malformed state", () => {
    expect(new TypeCaptionsState(editorState(stateApi(undefined))).read()).toBeUndefined();
    expect(new TypeCaptionsState(editorState(stateApi("broken"))).read()).toBeUndefined();
    expect(
      new TypeCaptionsState(editorState(stateApi({ typeCaptionsVisible: "no" }))).read(),
    ).toBeUndefined();
  });
});
