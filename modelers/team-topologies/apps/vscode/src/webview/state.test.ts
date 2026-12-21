import { describe, expect, it } from "vitest";
import { LegacyWebviewState } from "./state";

function stateApi(initial: unknown) {
  let state = initial;
  return {
    getState: () => state,
    setState: (next: unknown) => {
      state = next;
    },
    current: () => state,
  };
}

describe("takeLegacyLegendOpen", () => {
  it("carries the stored choice over once and removes the old key", () => {
    const api = stateApi({ legendOpen: false, modelerShell: { view: 1 } });
    expect(new LegacyWebviewState(api).takeLegendOpen()).toBe(false);
    expect(api.current()).toEqual({ modelerShell: { view: 1 } });
    expect(new LegacyWebviewState(api).takeLegendOpen()).toBeUndefined();
  });

  it("leaves a state without the old key alone", () => {
    const api = stateApi(undefined);
    expect(new LegacyWebviewState(api).takeLegendOpen()).toBeUndefined();
    expect(api.current()).toBeUndefined();
  });
});
