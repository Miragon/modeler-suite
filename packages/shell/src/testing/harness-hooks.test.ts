import { describe, expect, it } from "vitest";
import type { ShellConformanceHarness } from "./harness.js";
import { HarnessHooks } from "./harness-hooks.js";

describe("HarnessHooks.contradictions", () => {
  it("reports a hook the harness both gives and declares absent", () => {
    const hook = async () => {};
    const harness = {
      host: "ide" as const,
      themes: ["light" as const],
      open: hook,
      show: { legend: hook, invalid: hook },
      absent: ["legend", "inspector", "invalid"] as const,
    };
    expect(
      HarnessHooks.of(harness).contradictions(["legend", "inspector", "problems", "status"]),
    ).toEqual(['harness: absent lists "legend", but show.legend is given']);
    expect(HarnessHooks.of(harness).contradictions(["invalid"])).toEqual([
      'harness: absent lists "invalid", but show.invalid is given',
    ]);
    const withoutMenuAction = {
      ...harness,
      absent: ["canvasMenuAction", "problemSelection"] as const,
    };
    expect(
      HarnessHooks.of(withoutMenuAction).contradictions(["canvasMenuAction", "problemSelection"]),
    ).toEqual([]);
  });

  it("reports a label editor the harness both gives and declares absent", () => {
    const harness = {
      host: "ide" as const,
      themes: ["light" as const],
      open: async () => {},
      labelEditor: { open: async () => "Renamed" },
      absent: ["labelEditor"] as const,
    };
    expect(HarnessHooks.of(harness).contradictions(["labelEditor"])).toEqual([
      'harness: absent lists "labelEditor", but harness.labelEditor is given',
    ]);
    expect(
      HarnessHooks.of({ ...harness, labelEditor: undefined }).contradictions(["labelEditor"]),
    ).toEqual([]);
  });

  it("names a drop fixture the harness both gives and declares absent", () => {
    const harness = {
      host: "web" as const,
      themes: ["light"] as const,
      async open() {},
      drop: { accepted: { name: "a.json", type: "application/json", text: "{}" } },
      absent: ["drop", "toast"] as const,
      show: { async toast() {} },
    };
    expect(HarnessHooks.of(harness).contradictions(["drop", "toast", "emptyState"])).toEqual([
      'harness: absent lists "drop", but harness.drop is given',
      'harness: absent lists "toast", but show.toast is given',
    ]);
  });
});

describe("HarnessHooks.webSkips", () => {
  const harness = (host: ShellConformanceHarness["host"]): ShellConformanceHarness => ({
    host,
    themes: ["light"],
    open: async () => {},
  });

  it("asks only the web host for the toast and start-screen hooks", () => {
    const hooks = { toast: "the toasts", emptyState: "the start screen" };
    expect(HarnessHooks.of(harness("web")).webSkips(hooks)).toEqual([
      { hook: "toast", reason: "show.toast is undefined: the toasts not verified" },
      { hook: "emptyState", reason: "show.emptyState is undefined: the start screen not verified" },
    ]);
    for (const host of ["ide", "embedded"] as const) {
      expect(HarnessHooks.of(harness(host)).webSkips(hooks)).toEqual([]);
    }
  });
});
