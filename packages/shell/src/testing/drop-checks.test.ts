import { describe, expect, it } from "vitest";
import { DropState } from "./drop-checks.js";
import type { DropZoneFacts } from "./drop-facts.js";

describe("the drop zone (guide §9)", () => {
  const container = { width: 1280, height: 900 };
  const roles = {
    hover: "rgb(238, 241, 253)",
    interaktion: "rgb(51, 93, 229)",
    dangerFlaeche: "rgb(251, 238, 240)",
    danger: "rgb(205, 24, 57)",
    flaecheHoch: "rgb(255, 255, 255)",
  };
  const facts = (
    state: "over" | "forbidden",
    extra: Partial<DropZoneFacts> = {},
  ): DropZoneFacts => ({
    state,
    events: [
      { type: "dragenter", defaultPrevented: true, dropEffect: state === "over" ? "copy" : "none" },
      { type: "dragover", defaultPrevented: true, dropEffect: state === "over" ? "copy" : "none" },
    ],
    zone: {
      visible: true,
      box: { left: 12, top: 12, width: 1256, height: 876 },
      ariaHidden: "true",
      background: state === "over" ? roles.hover : roles.dangerFlaeche,
      borderStyle: "dashed",
      borderWidth: "2px",
      borderColor: state === "over" ? roles.interaktion : roles.danger,
      radius: "16px",
      cursor: "auto",
    },
    chip: { text: "Drop file here", background: roles.flaecheHoch },
    roles,
    ...extra,
  });

  it("accepts drag-over and forbidden in the colours of guide §9", () => {
    expect(new DropState(facts("over")).problems("over", "a drag", container)).toEqual([]);
    expect(new DropState(facts("forbidden")).problems("forbidden", "two files", container)).toEqual(
      [],
    );
  });

  it("reports the wrong state, an unprevented drag, the drop effect, the inset, the colours and the chip", () => {
    const broken = facts("over", {
      events: [{ type: "dragover", defaultPrevented: false, dropEffect: "copy" }],
      chip: { text: "", background: roles.hover },
    });
    broken.zone = {
      ...broken.zone!,
      box: { left: 0, top: 12, width: 1268, height: 876 },
      ariaHidden: null,
    };
    expect(new DropState(broken).problems("forbidden", "two files", container)).toEqual([
      'drop-zone: two files sets data-drop="over", expected "forbidden" (guide §9)',
      "drop-zone: two files is not prevented, so the browser would open the file",
      'drop-zone: two files has dropEffect "copy", expected "none"',
      "drop-zone: left is 0px, expected 12px (±1px) (two files)",
      'drop-zone: the overlay lacks aria-hidden="true"',
      `drop-zone: two files fills ${roles.hover}, expected --cd-ui-danger-flaeche (${roles.dangerFlaeche}) (guide §9)`,
      `drop-zone: two files has a 2px dashed ${roles.interaktion} border, expected 2px dashed --cd-ui-danger (${roles.danger}) (guide §9)`,
      "drop-zone: two files shows no chip text (guide §9)",
    ]);
    const chip = facts("over", { chip: { text: "Drop file here", background: roles.hover } });
    expect(new DropState(chip).problems("over", "a drag", container)).toEqual([
      `drop-zone: the chip fills ${roles.hover}, expected --cd-ui-flaeche-hoch (${roles.flaecheHoch})`,
    ]);
    expect(
      new DropState(facts("over", { zone: null })).problems("over", "a drag", container),
    ).toEqual(["drop-zone: a drag shows no drop zone (guide §9)"]);
  });

  it("leaves drags without files alone", () => {
    const none: DropZoneFacts = {
      ...facts("over"),
      state: null,
      zone: { ...facts("over").zone!, visible: false },
    };
    none.events = [{ type: "dragover", defaultPrevented: false, dropEffect: "none" }];
    expect(new DropState(none).problems("none", "a text drag", container)).toEqual([]);
    expect(new DropState(facts("over")).problems("none", "a text drag", container)).toEqual([
      'drop-zone: a text drag sets data-drop="over"; it is no file drag',
      "drop-zone: a text drag shows the drop zone",
      "drop-zone: a text drag is prevented; the drop zone leaves non-file drags alone",
    ]);
  });
});
