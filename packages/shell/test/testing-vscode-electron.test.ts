import { describe, expect, it } from "vitest";
import * as vsCodeElectron from "../src/testing-vscode-electron.js";

describe("the entry @miragon/modeler-shell/testing/vscode-electron", () => {
  it.each(["VSCODE_SMOKE_OPT_IN_STEPS", "vsCodeSmokeOptIn"])(
    "no longer exports %s, removed in 0.9",
    (name) => {
      expect(vsCodeElectron).not.toHaveProperty(name);
    },
  );

  it("no longer exports the type VsCodeSmokeOptInStep, removed in 0.9", () => {
    // @ts-expect-error the type is gone; VsCodeSmokeSkippableStep replaces it
    const step: vsCodeElectron.VsCodeSmokeOptInStep = "keys";
    expect(step).toBe("keys");
  });
});
