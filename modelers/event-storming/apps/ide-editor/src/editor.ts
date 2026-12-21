// First: the schema model builds its Zod schemas on import, and a webview's CSP forbids the eval
// Zod would probe for.
import "./zod-jitless.js";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import {
  boardMenu,
  boardShortcuts,
  createCollaborativeModeler,
  type BoardLevels,
  type CollaborativeEventStormingModeler,
  type EventStormingAggregates,
  type EventStormingReadOnly,
  type TypeCaptions,
} from "@miragon/event-storming-renderer";
import { openShellDialog } from "@miragon/modeler-shell";
import type { IdeEditorContext, IdeEditorDefinition } from "@miragon/modeler-shell/ide";
import { BoardPicture } from "./io.js";
import { TypeCaptionsState } from "./state.js";

interface DiagramElement {
  parent?: unknown;
  waypoints?: unknown;
}

type BoardEditorContext = IdeEditorContext<CollaborativeEventStormingModeler>;

/** What the board editor reads of the diagram and offers in its menu and image exports. */
class IdeBoardEditor {
  readonly #modeler: CollaborativeEventStormingModeler;

  constructor(modeler: CollaborativeEventStormingModeler) {
    this.#modeler = modeler;
  }

  service<T>(name: string): T {
    return this.#modeler.diagram.get<T>(name);
  }

  /** Compares two DSL texts modulo line endings and trailing whitespace, what a save changes. */
  static sameBoardText(a: string, b: string): boolean {
    return a.replace(/\r\n/g, "\n").trim() === b.replace(/\r\n/g, "\n").trim();
  }

  static menu(context: BoardEditorContext) {
    const editor = new IdeBoardEditor(context.modeler);
    const aggregates = editor.service<EventStormingAggregates>("eventStormingAggregates");
    return boardMenu({
      levels: editor.service<BoardLevels>("eventStormingModeling"),
      typeCaptions: editor.service<TypeCaptions>("eventStormingViewOptions"),
      onTypeCaptionsToggled: (visible) => new TypeCaptionsState(context.host.state).write(visible),
      aggregates: {
        hasAggregates: () => aggregates.hasAggregates(),
        showAggregates: () =>
          aggregates.showDialog({ container: context.shell.root, openDialog: openShellDialog }),
      },
      exports: {
        png: context.exportAction("png"),
        svg: context.exportAction("svg"),
        transparentPng: context.exportAction("png-transparent"),
        json: context.exportAction("json"),
      },
      showKeyboardShortcuts: () => context.shell.showShortcutsDialog(boardShortcuts(context.shell)),
    });
  }

  async boardPicture(transparent: boolean): Promise<{ data: Blob; fontFallback: boolean }> {
    const { svg } = await this.#modeler.diagram.saveSVG();
    const { png, fontFallback } = await new BoardPicture(svg).png(transparent);
    return { data: png, fontFallback };
  }
}

const PNG_EXPORT_FAILED = "Couldn't export the board as PNG. Try again, or export it as SVG.";

/**
 * The Event Storming board as an IDE editor, shared by the VS Code webview and the Orca editor.
 * Event Storming's keyboard listens on `document` and must run before the shell's key listener, so
 * the diagram comes first; its imports are silent and fitted, as the contract defines.
 */
export const boardEditor: IdeEditorDefinition<CollaborativeEventStormingModeler> = {
  name: "Event Storming board",
  themes: eventStormingNotation.themes,
  createModeler: ({ additionalModules, undoRedoKeys, fitInsets }) =>
    createCollaborativeModeler({
      additionalModules,
      undoRedoKeys,
      freeArea: { insets: fitInsets },
    }),
  setCanvasReadOnly: (modeler, readOnly, options) =>
    new IdeBoardEditor(modeler)
      .service<EventStormingReadOnly>("eventStormingReadOnly")
      .setReadOnly(readOnly, options),
  isEmpty: (modeler) =>
    !new IdeBoardEditor(modeler)
      .service<{ getAll(): DiagramElement[] }>("elementRegistry")
      .getAll()
      .some((element) => element.parent && !element.waypoints),
  menu: IdeBoardEditor.menu,
  sameText: IdeBoardEditor.sameBoardText,
  exports: {
    png: {
      suggestedName: "board.png",
      mimeType: "image/png",
      failure: PNG_EXPORT_FAILED,
      picture: true,
      produce: (modeler) => new IdeBoardEditor(modeler).boardPicture(false),
    },
    svg: {
      suggestedName: "board.svg",
      mimeType: "image/svg+xml",
      failure: "Couldn't export the board as SVG. Try again.",
      picture: true,
      produce: async (modeler) => ({ data: (await modeler.diagram.saveSVG()).svg }),
    },
    "png-transparent": {
      suggestedName: "board.png",
      mimeType: "image/png",
      failure: PNG_EXPORT_FAILED,
      picture: true,
      produce: (modeler) => new IdeBoardEditor(modeler).boardPicture(true),
    },
    json: {
      suggestedName: "board.json",
      mimeType: "application/json",
      failure: "Couldn't export the board as JSON. Try again.",
      produce: (modeler) => ({ data: JSON.stringify(modeler.diagram.exportMap(), null, 2) }),
    },
  },
  withExampleInserted: eventStormingNotation.withExampleInserted,
  afterMount({ modeler, host }) {
    if (new TypeCaptionsState(host.state).read() === false) {
      new IdeBoardEditor(modeler)
        .service<TypeCaptions>("eventStormingViewOptions")
        .setTypeCaptionsVisible(false);
    }
  },
};
