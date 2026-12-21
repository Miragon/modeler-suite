// First: the webview CSP forbids eval, which Zod probes for when the schemas are built.
import "./zod-jitless.js";
import {
  TEAM_TOPOLOGIES_THEMES,
  createCollaborativeModeler,
  diagramMenu,
  diagramShortcuts,
  isTtElement,
  renderLegend,
  type CollaborativeTeamTopologiesModeler,
  type Modeler,
  type TtReadOnly,
} from "@miragon/team-topologies-renderer";
import { Topology } from "@miragon/team-topologies-schema-model";
import { makeRoomForLegend, mountInspector } from "@miragon/team-topologies-ui";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { IdeEditorDefinition } from "@miragon/modeler-shell/ide";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { EmbeddedDocument } from "./io.js";

type TeamTopologiesEditor = IdeEditorDefinition<CollaborativeTeamTopologiesModeler> & {
  /**
   * A save shortcut moves no focus, so the field would not commit; only while this document has the
   * focus, as refocusing the field would pull the focus back.
   */
  commitPanelDraft(shell: ShellHandle): void;
};

export async function embeddedPng(modeler: CollaborativeTeamTopologiesModeler) {
  let fontFallback = false;
  const { svg } = (modeler.diagram as Modeler).saveSVG();
  const data = await new EmbeddedDocument(svg, modeler.exportText()).inPng({
    onFontFallback: () => {
      fontFallback = true;
    },
  });
  return { data, fontFallback };
}

/** The diagram as an IDE editor for VS Code and Orca, one per mount; exports embed the document. */
export function createDiagramEditor(): TeamTopologiesEditor {
  let inspector: ReturnType<typeof mountInspector> | undefined;
  const diagramOf = (modeler: CollaborativeTeamTopologiesModeler) => modeler.diagram as Modeler;
  return {
    name: "Team Topologies diagram",
    themes: TEAM_TOPOLOGIES_THEMES,
    createModeler: ({ additionalModules, undoRedoKeys, fitInsets }) =>
      createCollaborativeModeler({
        additionalModules,
        undoRedoKeys,
        fitOnImport: false,
        freeArea: { insets: fitInsets },
      }),
    setCanvasReadOnly(modeler, readOnly) {
      diagramOf(modeler).get<TtReadOnly>("ttReadOnly").setReadOnly(readOnly);
      inspector?.setReadOnly(readOnly);
    },
    isEmpty: (modeler) =>
      !diagramOf(modeler)
        .get<{ getAll(): Parameters<typeof isTtElement>[0][] }>("elementRegistry")
        .getAll()
        .some(isTtElement),
    menu: (context) =>
      diagramMenu({
        exports: { png: context.exportAction("png"), svg: context.exportAction("svg") },
        showKeyboardShortcuts: () =>
          context.shell.showShortcutsDialog(diagramShortcuts(context.shell)),
      }),
    sameText(text, exported) {
      try {
        return Topology.parse(text).text() === exported;
      } catch {
        return false;
      }
    },
    exports: {
      png: {
        suggestedName: "team-topology.png",
        mimeType: "image/png",
        failure: "Couldn't export the PNG. Try again, or export as SVG.",
        produce: embeddedPng,
      },
      svg: {
        suggestedName: "team-topology.svg",
        mimeType: "image/svg+xml",
        failure: "Couldn't export the SVG. Try again, or export as PNG.",
        produce: (modeler) => ({
          data: new EmbeddedDocument(
            diagramOf(modeler).saveSVG().svg,
            modeler.exportText(),
          ).inSvg(),
        }),
      },
    },
    withExampleInserted: teamTopologiesNotation.withExampleInserted,
    shellOptions: (modeler, host) => ({
      legend: {
        render: renderLegend,
        open: host.state.legendOpen,
        onToggle: (open) => {
          if (open) makeRoomForLegend(diagramOf(modeler).get("selection"));
          host.state.writeLegendOpen(open);
        },
      },
      inspector: { label: "Properties" },
    }),
    afterMount({ shell, modeler }) {
      if (!shell.inspector) throw new Error("The shell mounted no inspector slot.");
      const mounted = mountInspector(shell.inspector, diagramOf(modeler));
      inspector = mounted;
      return () => mounted.destroy();
    },
    commitPanelDraft(shell) {
      const active = document.activeElement;
      const panel = shell.inspector?.element;
      if (!document.hasFocus() || !(active instanceof HTMLElement) || !panel?.contains(active)) {
        return;
      }
      active.blur();
      active.focus({ preventScroll: true });
    },
  };
}
