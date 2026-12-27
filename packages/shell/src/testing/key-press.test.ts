import { describe, expect, it } from "vitest";

import { type KeyReach, KeyPress } from "./key-press.js";
import type { RecordedKey } from "./page-tools.js";

describe("KeyPress.reachProblem", () => {
  const key = (defaultPrevented: boolean): RecordedKey => ({
    key: "=",
    code: "Equal",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented,
  });

  it.each([
    ["handled", "ide", [], true],
    ["handled", "ide", [key(true)], false],
    ["blocked", "ide", [], true],
    ["canvas", "ide", [key(true)], false],
    ["free", "ide", [key(false)], true],
    ["free", "ide", [], false],
    ["handled", "web", [key(true)], true],
    ["handled", "web", [key(false)], false],
    ["handled", "embedded", [], false],
    ["blocked", "web", [key(false)], true],
    ["blocked", "embedded", [key(true)], false],
    ["canvas", "web", [key(true)], true],
    ["free", "web", [key(true)], false],
    ["free", "web", [key(false), key(false)], false],
  ] as const)(
    "%s key in the %s host, window saw %j: conforming %s",
    (reach, host, recorded, conforming) => {
      const problem = new KeyPress("Control+Equal").reachProblem(reach as KeyReach, host, {
        keys: recorded,
      });
      if (conforming) expect(problem).toBeUndefined();
      else expect(problem).toEqual(expect.any(String));
    },
  );

  it("names VS Code for a key that reaches window in the IDE host", () => {
    expect(
      new KeyPress("Control+Equal on the canvas").reachProblem("handled", "ide", {
        keys: [key(true)],
      }),
    ).toBe(
      "Control+Equal on the canvas reached a keydown listener on window; in the IDE host the shell stops it on document, or VS Code runs it again (guide §13.5)",
    );
  });

  it("reads preventDefault on document where the IDE host stops the key", () => {
    const stopped = (prevented: boolean) => ({ keys: [], documentKeys: [key(prevented)] });
    expect(
      new KeyPress("Control+Equal").reachProblem("handled", "ide", stopped(true)),
    ).toBeUndefined();
    expect(new KeyPress("Control+Equal").reachProblem("handled", "ide", stopped(false))).toBe(
      "Control+Equal was stopped but not prevented; a handled key also calls preventDefault",
    );
    expect(
      new KeyPress("Control+KeyZ in a text field").reachProblem("blocked", "ide", stopped(false)),
    ).toBeUndefined();
    expect(
      new KeyPress("Control+KeyZ in a text field").reachProblem("blocked", "ide", stopped(true)),
    ).toBe(
      "Control+KeyZ in a text field was prevented; the shell only stops it, so the field, dialog or browser still acts (guide §13.5)",
    );
  });
});

describe("KeyPress.afterDestroyProblem", () => {
  const recorded = (defaultPrevented: boolean): RecordedKey[] => [
    {
      key: "=",
      code: "Equal",
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented,
    },
  ];

  it("wants every chrome key to pass untouched once the shell is gone", () => {
    expect(new KeyPress("Control+Equal").afterDestroyProblem(recorded(false))).toBeUndefined();
    expect(new KeyPress("Control+Equal").afterDestroyProblem(recorded(true))).toMatch(
      /still installed/,
    );
    expect(new KeyPress("Control+Equal").afterDestroyProblem([])).toMatch(/still stops it/);
  });
});
