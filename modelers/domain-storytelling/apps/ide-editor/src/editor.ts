import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import {
  EXPORT_BACKGROUND,
  createCollaborativeModeler,
  diagramMenu,
  diagramShortcuts,
  type CollaborativeDomainStoryModeler,
} from "@miragon/domain-storytelling-renderer";
import { EMPTY_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { openShellDialog } from "@miragon/modeler-shell";
import type { IdeEditorDefinition } from "@miragon/modeler-shell/ide";
import { svgToPng } from "@miragon/modeler-shell/export";
import { GEIST_FACES } from "./geist.js";

/**
 * The story the canvas exported, compared with a document's text. egon-core's canonical writer
 * needs the canvas, so a text counts as the same when it differs only in its layout; a blank text
 * is the empty story it imports as.
 */
class ExportedStory {
  constructor(private readonly exported: string) {}

  isTheStoryOf(text: string): boolean {
    if (text.trim() === "") return this.exported === EMPTY_DOCUMENT;
    if (ExportedStory.#normalized(text) === ExportedStory.#normalized(this.exported)) return true;
    const compactText = ExportedStory.#compact(text);
    return compactText !== undefined && compactText === ExportedStory.#compact(this.exported);
  }

  /** Line endings and trailing white space are no change of the story. */
  static #normalized(text: string): string {
    return text
      .split(/\r\n|\n|\r/)
      .map((line) => line.trimEnd())
      .join("\n")
      .trimEnd();
  }

  /** The JSON without its layout, or undefined while the text is no JSON. */
  static #compact(text: string): string | undefined {
    try {
      return JSON.stringify(JSON.parse(text));
    } catch {
      return undefined;
    }
  }
}

/**
 * The domain story as an IDE editor, mounted by the VS Code webview. The shell fits the content
 * into the free area itself, so the modeler's own fit is off.
 */
export const storyEditor: IdeEditorDefinition<CollaborativeDomainStoryModeler> = {
  name: "domain story",
  themes: domainStorytellingNotation.themes,
  createModeler: ({ additionalModules, undoRedoKeys, freeRectCenter }) =>
    createCollaborativeModeler({
      additionalModules,
      undoRedoKeys,
      freeArea: { center: freeRectCenter },
      fitOnImport: false,
    }),
  // The shell shows the marks of the lock, after its delay; egon-core's canvas shows none.
  setCanvasReadOnly: (modeler, readOnly) => modeler.setReadOnly(readOnly),
  isEmpty: (modeler) => modeler.contentBounds() === undefined,
  menu: (context) =>
    diagramMenu({
      model: {
        replay: {
          isPossible: () => context.modeler.replay.isPossible(),
          isRunning: () => context.modeler.replay.isRunning(),
          start: () => context.modeler.replay.start(context.shell),
          stop: () => context.modeler.replay.stop(),
        },
        showStoryProperties: () =>
          context.modeler.showStoryProperties({
            container: context.shell.root,
            openDialog: openShellDialog,
          }),
        showStoryIcons: () =>
          context.modeler.showStoryIcons({
            container: context.shell.root,
            openDialog: openShellDialog,
          }),
      },
      exports: { png: context.exportAction("png"), svg: context.exportAction("svg") },
      showKeyboardShortcuts: () =>
        void context.shell.showShortcutsDialog(diagramShortcuts(context.shell)),
    }),
  sameText: (text, exported) => new ExportedStory(exported).isTheStoryOf(text),
  // The document's own text while the canvas shows the same story, so its formatting stays and a
  // blank file is not written until the story changes.
  exportText: (modeler, reconciledText) => {
    const text = modeler.exportText();
    return new ExportedStory(text).isTheStoryOf(reconciledText) ? reconciledText : text;
  },
  exports: {
    png: {
      suggestedName: "domain-story.png",
      mimeType: "image/png",
      failure: "Couldn't export the story as PNG. Try again, or export it as SVG.",
      picture: true,
      async produce(modeler) {
        let fontFallback = false;
        const { svg } = await modeler.extensions.exportSVG();
        const png = await svgToPng(svg, {
          background: EXPORT_BACKGROUND,
          fonts: GEIST_FACES,
          onFontFallback: () => {
            fontFallback = true;
          },
        });
        return { data: png, fontFallback };
      },
    },
    svg: {
      suggestedName: "domain-story.svg",
      mimeType: "image/svg+xml",
      failure: "Couldn't export the story as SVG. Try again.",
      picture: true,
      produce: async (modeler) => ({ data: (await modeler.extensions.exportSVG()).svg }),
    },
  },
  withExampleInserted: domainStorytellingNotation.withExampleInserted,
};
