import type * as vscode from "vscode";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  EditorCommandTargets,
  type TabGroupLike,
  type TabLike,
  type VsCodeCommandTargetsLike,
} from "./index.js";

class FakeUri {
  constructor(readonly path: string) {}
}

class FakeTabInputCustom {
  constructor(
    readonly uri: FakeUri,
    readonly viewType: string,
  ) {}
}

class FakeTabInputText {
  constructor(readonly uri: FakeUri) {}
}

const DIAGRAM = "modeler.diagram";
const PNG_DIAGRAM = "modeler.pngDiagram";

const tab = (input: unknown, viewColumn = 1): TabLike => ({ input, group: { viewColumn } });
const diagramTab = (path: string, viewColumn = 1, viewType = DIAGRAM): TabLike =>
  tab(new FakeTabInputCustom(new FakeUri(path), viewType), viewColumn);
const group = (tabs: readonly TabLike[], activeTab?: TabLike): TabGroupLike => ({
  tabs,
  activeTab,
});

function targets(activeTabGroup: TabGroupLike, all: readonly TabGroupLike[] = [activeTabGroup]) {
  const executeCommand = vi.fn(async () => undefined);
  const fakeVsCode: VsCodeCommandTargetsLike<FakeUri> = {
    window: { tabGroups: { activeTabGroup, all } },
    commands: { executeCommand },
    Uri: FakeUri,
    TabInputCustom: FakeTabInputCustom,
  };
  return { commandTargets: new EditorCommandTargets(fakeVsCode), executeCommand };
}

describe("EditorCommandTargets", () => {
  describe("resourceOf", () => {
    it("takes the URI an editor title button or the explorer passes", () => {
      const { commandTargets } = targets(group([]));
      const uri = new FakeUri("/work/map.wmap");
      expect(commandTargets.resourceOf(uri)).toBe(uri);
    });

    it.each([
      ["nothing, as from the Command Palette", undefined],
      ["a string", "/work/map.wmap"],
      ["a URI-like object of another kind", { path: "/work/map.wmap" }],
      ["null", null],
    ])("has no resource for %s", (_, argument) => {
      const { commandTargets } = targets(group([]));
      expect(commandTargets.resourceOf(argument)).toBeUndefined();
    });
  });

  describe("revealRestoredTab", () => {
    it("shows a restored tab of the view type in its group and returns its document", async () => {
      const restored = diagramTab("/work/a.wmap", 2);
      const { commandTargets, executeCommand } = targets(group([restored]));

      const uri = await commandTargets.revealRestoredTab(DIAGRAM);

      expect(uri?.path).toBe("/work/a.wmap");
      expect(executeCommand).toHaveBeenCalledExactlyOnceWith("vscode.openWith", uri, DIAGRAM, 2);
    });

    it("looks in the active group first, then among the tabs the groups show, then anywhere", async () => {
      const inActiveGroup = diagramTab("/work/active.wmap", 1);
      const shownElsewhere = diagramTab("/work/shown.wmap", 2);
      const hiddenElsewhere = diagramTab("/work/hidden.wmap", 3);
      const otherGroup = group([hiddenElsewhere, shownElsewhere], shownElsewhere);
      const hiddenGroup = group([hiddenElsewhere]);

      const withActive = targets(group([inActiveGroup]), [otherGroup, group([inActiveGroup])]);
      expect((await withActive.commandTargets.revealRestoredTab(DIAGRAM))?.path).toBe(
        "/work/active.wmap",
      );

      const withShown = targets(group([]), [hiddenGroup, otherGroup]);
      expect((await withShown.commandTargets.revealRestoredTab(DIAGRAM))?.path).toBe(
        "/work/shown.wmap",
      );

      const withHidden = targets(group([]), [hiddenGroup]);
      expect((await withHidden.commandTargets.revealRestoredTab(DIAGRAM))?.path).toBe(
        "/work/hidden.wmap",
      );
    });

    it("passes over text tabs and the tabs of other editors", async () => {
      const textTab = tab(new FakeTabInputText(new FakeUri("/work/a.wmap")));
      const otherEditor = diagramTab("/work/b.png", 1, "other.editor");
      const { commandTargets, executeCommand } = targets(group([textTab, otherEditor]));

      expect(await commandTargets.revealRestoredTab(DIAGRAM)).toBeUndefined();
      expect(executeCommand).not.toHaveBeenCalled();
    });

    it("takes a tab of any of the view types, and opens it in its own", async () => {
      const pngTab = diagramTab("/work/a.png", 1, PNG_DIAGRAM);
      const { commandTargets, executeCommand } = targets(group([pngTab]));

      const uri = await commandTargets.revealRestoredTab(DIAGRAM, PNG_DIAGRAM);

      expect(uri?.path).toBe("/work/a.png");
      expect(executeCommand).toHaveBeenCalledExactlyOnceWith(
        "vscode.openWith",
        uri,
        PNG_DIAGRAM,
        1,
      );
    });

    it("finds none without a view type", async () => {
      const { commandTargets } = targets(group([diagramTab("/work/a.wmap")]));
      expect(await commandTargets.revealRestoredTab()).toBeUndefined();
    });
  });

  it("takes the real vscode namespace and gives its own URIs back", () => {
    expectTypeOf<typeof vscode>().toExtend<VsCodeCommandTargetsLike<vscode.Uri>>();
    const revealed = (vscodeNamespace: typeof vscode) =>
      new EditorCommandTargets(vscodeNamespace).revealRestoredTab(DIAGRAM);
    expectTypeOf(revealed).returns.toEqualTypeOf<Promise<vscode.Uri | undefined>>();
  });
});
