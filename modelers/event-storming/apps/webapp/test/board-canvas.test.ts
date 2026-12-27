// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import tokens from "@miragon/event-storming-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import { PICTURE_BACKGROUND, BoardCanvas } from "../src/board-canvas.js";

describe("the web app's board canvas", () => {
  it("draws the PNG on the ground of guide §10.7, hell['--cd-ui-grund']", () => {
    expect(PICTURE_BACKGROUND).toBe(tokens.hell["--cd-ui-grund"]);
  });

  it("shows a parser finding's line apart from its message, and its source after the line", () => {
    expect(
      BoardCanvas.findings([
        {
          message: "Line 3: Couldn't read this line. It stays in the file unchanged.",
          line: 3,
          source: "event B [abc, 20]",
        },
        { message: "“actor_a” is pinned to “x”, which isn’t on the board.", elementId: "actor_a" },
      ]),
    ).toEqual([
      {
        message: "Couldn't read this line. It stays in the file unchanged.",
        line: 3,
        text: "event B [abc, 20]",
        elementId: undefined,
      },
      {
        message: "“actor_a” is pinned to “x”, which isn’t on the board.",
        line: undefined,
        text: undefined,
        elementId: "actor_a",
      },
    ]);
  });
});
