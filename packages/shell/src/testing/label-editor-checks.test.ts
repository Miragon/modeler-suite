import { describe, expect, it } from "vitest";

import { LabelEditorState, LabelEditorStep, DocumentChange } from "./label-editor-checks.js";
import { type LabelEditorFacts } from "./diagram-facts.js";

describe("label editor checks (contract L5, and the keep-open it recommends)", () => {
  const EDITING: LabelEditorFacts = {
    editing: true,
    focused: "textarea.demo-label-editor",
    text: "Renamed box 1",
    view: "1 0 0 1 10 20",
  };

  function step(overrides: Partial<ConstructorParameters<typeof LabelEditorStep>[0]> = {}) {
    return {
      step: "a click on Fit",
      typed: "Renamed box 1",
      viewBefore: "1.35 0 0 1.35 -40 -60",
      after: EDITING,
      documentChanged: false,
      ...overrides,
    };
  }

  it("accepts an open editor holding the typed text", () => {
    expect(new LabelEditorState(EDITING).openProblems("Renamed box 1")).toEqual([]);
    expect(new LabelEditorState(EDITING).openProblems("box 1")).toEqual([]);
  });

  it("reports an open that typed nothing, left no editor or not the typed text", () => {
    expect(new LabelEditorState(EDITING).openProblems("")).toEqual([
      "label editor: labelEditor.open typed nothing, so the case would prove nothing",
    ]);
    expect(
      new LabelEditorState({
        ...EDITING,
        editing: false,
        focused: "svg",
        text: "",
      }).openProblems("Renamed box 1"),
    ).toEqual([
      'label editor: after labelEditor.open the focus is on svg, expected the label editor (a text field) holding "Renamed box 1"',
    ]);
    expect(new LabelEditorState(EDITING).openProblems("Renamed box 2")).toEqual([
      'label editor: after labelEditor.open the focused field holds "Renamed box 1", expected the typed "Renamed box 2"',
    ]);
  });

  it("accepts a view change that keeps the editor open with the typed text", () => {
    expect(new LabelEditorStep(step()).problems()).toEqual([]);
  });

  it("reports a commit, and only the commit, when the view change wrote the label", () => {
    expect(
      new LabelEditorStep(
        step({ documentChanged: true, after: { ...EDITING, editing: false, text: "" } }),
      ).problems(),
    ).toEqual([
      "label editor: a click on Fit committed the open label editor (documentState changed); a view change the host makes never commits it (contract L5)",
    ]);
  });

  it("reports an editor the view change closed or emptied without a commit", () => {
    expect(
      new LabelEditorStep(
        step({ after: { ...EDITING, editing: false, focused: "<body>", text: "" } }),
      ).problems(),
    ).toEqual([
      'label editor: after a click on Fit the focus is on <body>, not in the label editor; it stays open with the typed "Renamed box 1" (L5 recommends it, the shell kit requires it)',
    ]);
    expect(new LabelEditorStep(step({ after: { ...EDITING, text: "" } })).problems()).toEqual([
      'label editor: after a click on Fit the focused field holds "", expected the typed "Renamed box 1" (L5 recommends it, the shell kit requires it)',
    ]);
  });

  it("reports a step that left the view as it was, which proves nothing", () => {
    expect(new LabelEditorStep(step({ viewBefore: EDITING.view })).problems()).toEqual([
      "label editor: a click on Fit left the view as it was, so it proved nothing about a view change",
    ]);
    expect(new LabelEditorStep(step({ after: { ...EDITING, view: null } })).problems()).toEqual([
      "label editor: a click on Fit left the view as it was, so it proved nothing about a view change",
    ]);
  });

  it("tells a view at 100 % from one a zoom step or a fit left elsewhere", () => {
    // 100 % as one zoom step from a fit at 74 % leaves it, then the 74 % and 135 % steps
    expect(LabelEditorState.isViewAtActualSize("1 0 0 1 -112.5 41")).toBe(true);
    expect(LabelEditorState.isViewAtActualSize(" 1 0 0 1 0 0 ")).toBe(true);
    expect(LabelEditorState.isViewAtActualSize("0.741 0 0 0.741 4.2 -8")).toBe(false);
    expect(LabelEditorState.isViewAtActualSize("1.349 0 0 1.349 -40 -60")).toBe(false);
    expect(LabelEditorState.isViewAtActualSize("1 0 0 0.5 0 0")).toBe(false);
  });

  it("takes only an exact 1 in the probe's three decimals for 100 %, as the shell's Cmd/Ctrl+0 does", () => {
    // Cmd/Ctrl+0 leaves only a zoom of exactly 1 as it is and resets these, so they need no extra step
    expect(LabelEditorState.isViewAtActualSize("0.999 0 0 0.999 0 0")).toBe(false);
    expect(LabelEditorState.isViewAtActualSize("1.001 0 0 1.001 0 0")).toBe(false);
  });

  it("does not take a view it cannot read as a matrix for 100 %", () => {
    expect(LabelEditorState.isViewAtActualSize(null)).toBe(false);
    expect(LabelEditorState.isViewAtActualSize("")).toBe(false);
    expect(LabelEditorState.isViewAtActualSize("matrix(1, 0, 0, 1, 0, 0)")).toBe(false);
    expect(LabelEditorState.isViewAtActualSize("1 0 0 1 0")).toBe(false);
  });

  it("wants the user's commit after the view changes to show in documentState", () => {
    expect(new DocumentChange(true).labelCommitProblems()).toEqual([]);
    expect(new DocumentChange(false).labelCommitProblems()).toEqual([
      "label editor: a click on an empty spot of the canvas after the view changes left documentState as it was, so the case proved nothing; labelEditor.open types text the element's label does not hold yet, and documentState shows the commit a click elsewhere makes",
    ]);
  });
});

describe("DocumentChange.readOnlyProblems", () => {
  it("accepts a locked canvas that left the document as it was", () => {
    expect(new DocumentChange(false).readOnlyProblems()).toEqual([]);
  });

  it("reports a locked canvas that changed the document", () => {
    expect(new DocumentChange(true).readOnlyProblems()).toEqual([
      "read-only: Enter on the palette, a drag, a double-click and Delete on the locked canvas changed documentState; a read-only canvas changes no document (guide §13.5)",
    ]);
  });
});
