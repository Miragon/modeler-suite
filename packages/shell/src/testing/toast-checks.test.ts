import { describe, expect, it } from "vitest";
import {
  type ToastTiming,
  LiveRegions,
  ToastCheck,
  ToastList,
  ToastTimings,
} from "./toast-checks.js";
import type { ToastFacts } from "./toast-facts.js";

describe("toasts (guide §8)", () => {
  const toast = (text: string, extra: Partial<ToastFacts> = {}): ToastFacts => ({
    text,
    role: null,
    status: "success",
    box: { left: 400, top: 800, width: 480, height: 42 },
    client: { x: 640, y: 821 },
    buttons: [{ name: "Close", text: "", client: { x: 860, y: 821 } }],
    topmost: true,
    focused: false,
    contentWidth: 480,
    ...extra,
  });

  const heard = { persistent: true, announced: true };

  it("wants each card as wide as its content, at most the stack", () => {
    const short = { box: { left: 520, top: 800, width: 240, height: 42 }, contentWidth: 240 };
    expect(new ToastCheck(toast("Link copied", short)).widthProblems("success", 480)).toEqual([]);
    expect(
      new ToastCheck(toast("A long sentence", { contentWidth: 900 })).widthProblems("warning", 480),
    ).toEqual([]);
    expect(
      new ToastCheck(toast("Link copied", { contentWidth: 146 })).widthProblems("success", 480),
    ).toEqual([
      "toasts: the success toast's card is 480px wide for 146px of content; a card is as wide as its content, at most the stack's 480px (guide §8)",
    ]);
  });

  it("wants the text in a persistent alert region for errors and status otherwise, and a Close icon button", () => {
    expect(new ToastCheck(toast("Saved")).anatomyProblems("success", "en", heard)).toEqual([]);
    expect(new ToastCheck(toast("Failed")).anatomyProblems("danger", "en", heard)).toEqual([]);
    expect(
      new ToastCheck(
        toast("Failed", {
          role: "status",
          buttons: [{ name: "Dismiss", text: "", client: { x: 0, y: 0 } }],
          box: { left: 0, top: 0, width: 480, height: 30 },
        }),
      ).anatomyProblems("danger", "en", { persistent: true, announced: false }),
    ).toEqual([
      'toasts: the danger toast\'s text never reaches the role="alert" live region (guide §8, §12)',
      'toasts: the danger toast\'s card carries role="status"; the live region announces it, so a live card is read twice',
      'toasts: the Close button is named "Dismiss", expected "Close" (guide §8)',
      "toasts: the danger toast is 30px high, at least 40px (guide §8)",
    ]);
    expect(
      new ToastCheck(toast("Saved")).anatomyProblems("info", "en", {
        persistent: false,
        announced: false,
      }),
    ).toEqual([
      'toasts: no role="status" live region in the root before the first toast; a live region created together with its text is often not announced (guide §8, §12)',
    ]);
    expect(
      new ToastCheck(
        toast("Saved", { buttons: [{ name: "Undo", text: "Undo", client: { x: 0, y: 0 } }] }),
      ).anatomyProblems("info", "de", heard),
    ).toEqual(["toasts: the info toast has no Close icon button at its end (guide §8)"]);
    expect(
      new ToastCheck(
        toast("Saved", { buttons: [{ name: "", text: "", client: { x: 0, y: 0 } }] }),
      ).anatomyProblems("success", "de", heard),
    ).toEqual(["toasts: the success toast's Close button has no accessible name"]);
  });

  it("finds the live region of a toast's status", () => {
    const regions = [
      { role: "status", live: "polite", text: "Saved" },
      { role: "alert", live: "assertive", text: "" },
    ];
    expect(new LiveRegions(regions).forStatus("success")?.text).toBe("Saved");
    expect(new LiveRegions(regions).forStatus("warning")?.role).toBe("status");
    expect(new LiveRegions(regions).forStatus("danger")?.role).toBe("alert");
    expect(new LiveRegions([]).forStatus("danger")).toBeUndefined();
  });

  it("keeps at most three, evicts the oldest without an action and puts the newest at the bottom", () => {
    const shown = ["A", "B", "C", "D"];
    const stack = [
      toast("A Undo"),
      toast("C", { box: { left: 400, top: 750, width: 480, height: 42 } }),
      toast("D", { box: { left: 400, top: 800, width: 480, height: 42 } }),
    ];
    stack[0]!.box = { left: 400, top: 700, width: 480, height: 42 };
    expect(new ToastList(stack).stackProblems(shown, ["A", "C", "D"])).toEqual([]);
    const wrong = [toast("A"), toast("B"), toast("C"), toast("D")];
    wrong.forEach((entry, index) => (entry.box = { ...entry.box, top: 800 - index * 50 }));
    expect(new ToastList(wrong).stackProblems(shown, ["A", "C", "D"])).toEqual([
      "toasts: 4 toasts at once, at most 3 (guide §8)",
      'toasts: after 4 toasts the stack shows "A", "B", "C", "D"; expected "A", "C", "D" (at most 3, the oldest without an action leaves, guide §8)',
      "toasts: the newest toast is not at the bottom of the stack (guide §8)",
    ]);
    expect(new ToastList([toast("Conformance: B"), toast("other")]).shown(["A", "B"])).toEqual([
      "B",
    ]);
  });

  it("restarts a repeated toast instead of stacking it", () => {
    expect(new ToastList([toast("C"), toast("D")]).repeatedProblems("C")).toEqual([]);
    expect(new ToastList([toast("C"), toast("C")]).repeatedProblems("C")).toEqual([
      'toasts: a repeated "C" stacks 2 toasts; it restarts the shown one (API.md, Toasts)',
    ]);
  });

  it("reports toasts that close too early or too late", () => {
    const timing = (
      text: string,
      expectation: ToastTiming["expectation"],
      present: boolean,
      condition: ToastTiming["condition"],
    ): ToastTiming => ({ text, expectation, after: 3700, present, condition });
    expect(
      new ToastTimings([
        timing("plain", "gone", false, "plain"),
        timing("hovered", "present", true, "hovered"),
      ]).problems(),
    ).toEqual([]);
    expect(
      new ToastTimings([
        timing("plain", "gone", true, "plain"),
        timing("plain", "present", false, "plain"),
        timing("hovered", "present", false, "hovered"),
        timing("focused", "present", false, "focused"),
        timing("left", "present", false, "resumed"),
        timing("left", "gone", true, "resumed"),
        timing("undo", "present", false, "action"),
      ]).problems(),
    ).toEqual([
      'toasts: "plain" is still there 3700ms after it appeared; it closes after its lifetime (guide §8)',
      'toasts: "plain" closed within 3700ms after it appeared; it stays for its lifetime (guide §8)',
      'toasts: "hovered" closed within 3700ms after it appeared; hover pauses its time (guide §8)',
      'toasts: "focused" closed within 3700ms after it appeared; focus pauses its time (guide §8)',
      'toasts: "left" closed within 3700ms after the pointer and the focus left it; it resumes with at least 1.5s left (guide §8)',
      'toasts: "left" is still there 3700ms after the pointer and the focus left it; it closes after its lifetime (guide §8)',
      'toasts: "undo" closed within 3700ms after it appeared; a toast with an action never closes by itself (guide §8)',
    ]);
  });
});
