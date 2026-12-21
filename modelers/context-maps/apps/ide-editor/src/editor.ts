// Zod is set up for the webview's CSP before any module builds a schema.
import "./zod-jitless.js";
import {
  contextMapMenu,
  contextMapShortcuts,
  createCollaborativeModeler,
  createTitleDialog,
  isCmElement,
  renderLegend,
  READ_ONLY_CHANGED_EVENT,
  type CmReadOnly,
  type CollaborativeContextMapsModeler,
} from "@miragon/context-maps-renderer";
import { parseDocumentText, serializeDocumentText } from "@miragon/context-maps-schema-model";
import { serializeCml } from "@miragon/context-maps-cml";
import type { IdeEditorDefinition, IdeExportDefinition } from "@miragon/modeler-shell/ide";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { EmbeddedMap } from "./io.js";

type Modeler = CollaborativeContextMapsModeler;

/** "Export as PNG": the map on its ground with the document inside, so it opens again as the map. */
export async function embeddedPng(modeler: Modeler) {
  const { svg } = modeler.diagram.saveSVG();
  const { blob, fontFallback } = await new EmbeddedMap(svg, modeler.exportText()).toPng();
  return { data: blob, fontFallback };
}

const EXPORTS: Readonly<Record<"png" | "svg" | "json" | "cml", IdeExportDefinition<Modeler>>> = {
  png: {
    suggestedName: "context-map.png",
    mimeType: "image/png",
    failure: "Couldn't export the map as PNG. Try again, or export it as SVG.",
    picture: true,
    produce: embeddedPng,
  },
  svg: {
    suggestedName: "context-map.svg",
    mimeType: "image/svg+xml",
    failure: "Couldn't export the map as SVG. Try again.",
    picture: true,
    produce: async (modeler) => ({
      data: new EmbeddedMap(modeler.diagram.saveSVG().svg, modeler.exportText()).toSvg(),
    }),
  },
  json: {
    suggestedName: "context-map.cm.json",
    mimeType: "application/json",
    failure: "Couldn't export the map as JSON. Try again.",
    produce: (modeler) => ({ data: modeler.exportText() }),
  },
  cml: {
    suggestedName: "context-map.cml",
    mimeType: "text/plain",
    failure: "Couldn't export the map as CML. Try again.",
    produce: (modeler) => ({ data: serializeCml(modeler.diagram.exportDocument()) }),
  },
};

/**
 * The context map as an IDE editor, shared by the VS Code webview and the Orca editor: one per
 * mount, as it keeps the title dialog it creates.
 */
export function createContextMapEditor(): IdeEditorDefinition<Modeler> {
  let titleDialog: ReturnType<typeof createTitleDialog> | undefined;
  return {
    name: "context map",
    themes: contextMapsNotation.themes,
    createModeler: ({ additionalModules, undoRedoKeys, fitInsets }) =>
      createCollaborativeModeler({
        additionalModules,
        undoRedoKeys,
        freeArea: { insets: fitInsets },
      }),
    setCanvasReadOnly: (modeler, readOnly) =>
      modeler.diagram.get<CmReadOnly>("cmReadOnly").setReadOnly(readOnly),
    isEmpty: (modeler) =>
      !modeler.diagram
        .get<{ getAll(): Parameters<typeof isCmElement>[0][] }>("elementRegistry")
        .getAll()
        .some(isCmElement),
    menu: (context) =>
      contextMapMenu({
        exports: {
          png: context.exportAction("png"),
          svg: context.exportAction("svg"),
          json: context.exportAction("json"),
          cml: context.exportAction("cml"),
        },
        showKeyboardShortcuts: () =>
          context.shell.showShortcutsDialog(contextMapShortcuts(context.shell)),
        editTitle: () => titleDialog?.open(),
      }),
    sameText: (text, exported) => {
      const parsed = parseDocumentText(text);
      return parsed.ok && serializeDocumentText(parsed.document) === exported;
    },
    exports: EXPORTS,
    withExampleInserted: contextMapsNotation.withExampleInserted,
    shellOptions: (_modeler, host) => ({
      legend: {
        render: () => undefined,
        open: host.state.legendOpen,
        onToggle: (open) => host.state.writeLegendOpen(open),
      },
    }),
    afterMount({ shell, modeler }) {
      // The rows need the shell's tooltip, which exists only once the shell is mounted.
      if (shell.legend) renderLegend(shell.legend.body, { tooltip: shell.tooltip });
      const dialog = createTitleDialog(shell, {
        title: () => modeler.diagram.getMeta()?.title ?? "",
        setTitle: (title) => modeler.diagram.setMeta({ title }),
      });
      titleDialog = dialog;
      modeler.diagram.on<{ readOnly?: boolean }>(READ_ONLY_CHANGED_EVENT, (event) => {
        if (event.readOnly) dialog.close();
      });
      return () => dialog.destroy();
    },
  };
}
