import {
  createCollaborativeModeler as createEgonModeler,
  createCollaborativeViewer as createEgonViewer,
  type CollaborativeClientOptions,
  type CollaborativeClientWithExtensions,
} from "egon-core/collaborative";
import type {
  AppearanceSurface,
  CollaborativeModelerOptions,
  ImportResult,
} from "@miragon/modeler-api";
import { appearanceSurface } from "@miragon/modeler-diagram-js";
import { EMPTY_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import type { ModuleDeclaration } from "didi";
import type Canvas from "diagram-js/lib/core/Canvas";
import { storyContextPadModule } from "../context-pad/index.js";
import {
  DialogSlot,
  type ChromeDialog,
  type ChromeDialogOptions,
  type DialogChrome,
} from "../dialogs/index.js";
import { storyKeyboardModule } from "../keyboard/index.js";
import { storyLabelEditorModule } from "../label-editor/index.js";
import { storyPaletteModule } from "../palette/index.js";
import { StoryReplay, type ReplayChrome } from "../replay/index.js";
import { StoryIconSet, StoryIconsDialog } from "../story-icons/index.js";
import {
  StoryPropertiesDialog,
  storyPropertiesModule,
  type StoryProperties,
  type StoryPropertiesModeling,
} from "../story-properties/index.js";
import { storyTypographyModule } from "../typography/index.js";
import { ContentChanges } from "./content-changes.js";
import { LiveSessions } from "./live-session.js";

/** The contract's options plus extra diagram-js modules for every editor session. */
export interface DomainStoryModelerOptions extends CollaborativeModelerOptions {
  /** Instantiated in every editor session egon-core builds, after the wrapper's own modules. */
  additionalModules?: ModuleDeclaration[] | undefined;
}

/**
 * The live editor session's diagram-js injector, read anew at each call, and the element the
 * client draws into. A host moves `container` where the canvas belongs (the shell's slot), or
 * `attachTo` puts it into a host element.
 */
export interface DomainStoryDiagram {
  readonly container: HTMLElement;
  get<T>(name: string): T;
  get<T>(name: string, strict: false): T | undefined;
}

/** The story told sentence by sentence, with a bar of its own on the canvas. */
export interface DomainStoryReplay {
  /** Whether the story has a numbered activity, so there is something to tell. */
  isPossible(): boolean;
  isRunning(): boolean;
  /** From the first sentence, also on a read-only story and in the viewer. */
  start(chrome: ReplayChrome): void;
  stop(): void;
}

/** egon-core's collaborative client with what the suite's hosts need beside the contract. */
export interface CollaborativeDomainStoryModeler extends CollaborativeClientWithExtensions {
  readonly diagram: DomainStoryDiagram;
  /** `themes` are the notation's; `set` writes the mode on `diagram.container`. */
  readonly appearance: AppearanceSurface;
  /** The title, the description and the scope of the story on the canvas. */
  storyProperties(): StoryProperties;
  /**
   * Opens "Story properties…" in the host's chrome; does nothing on a read-only story. The dialog
   * closes with an import, with the lock and with the modeler, since its Apply would put older
   * values over what came in.
   */
  showStoryProperties(chrome: DialogChrome): void;
  /**
   * Opens "Icons…", the story's actors and work objects, as `showStoryProperties` opens its dialog.
   * Its Apply is one content change and, as egon-core keeps no icon edit in its history, no undo
   * step.
   */
  showStoryIcons(chrome: DialogChrome): void;
  /**
   * A host starts and ends a replay here, not through `extensions`: its bar follows its own steps,
   * and every change and import that ends the replay.
   */
  readonly replay: DomainStoryReplay;
  /** A blank text (empty, or white space only) imports as the empty story, `EMPTY_DOCUMENT`. */
  importText(text: string): Promise<ImportResult>;
}

/** The class on `diagram.container`. */
export const CONTAINER_CLASS = "domain-storytelling";

/**
 * egon-core shows an imported file's EGN version in a box of its own in the canvas's bottom right
 * corner, where the shell's zoom panel stands; the suite's chrome is the shell's, so it shows none.
 */
const NO_VERSION_BANNER = Object.freeze({ show: () => undefined, hide: () => undefined });

const STORY_MODULE: ModuleDeclaration = {
  __depends__: [
    storyPaletteModule,
    storyPropertiesModule,
    storyTypographyModule,
    storyContextPadModule,
    storyKeyboardModule,
    storyLabelEditorModule,
  ],
  domainStoryVersionBanner: ["value", NO_VERSION_BANNER],
};

type CreateEgonClient = (options: CollaborativeClientOptions) => CollaborativeClientWithExtensions;

/** One client of egon-core in its container, as the suite's hosts mount it. */
class StoryMount {
  readonly #container: HTMLElement;
  readonly #sessions = new LiveSessions();
  readonly #client: CollaborativeClientWithExtensions;
  readonly #contentChanges: ContentChanges;
  readonly #dialog = new DialogSlot();
  readonly #replay: StoryReplay;
  #attached = false;
  #destroyed = false;

  constructor(options: DomainStoryModelerOptions, createClient: CreateEgonClient) {
    this.#container = StoryMount.#createContainer();
    this.#client = createClient(StoryMount.#egonOptions(options, this.#sessions.module));
    this.#contentChanges = new ContentChanges(this.#client);
    // Attached at once, so a host reaches the diagram before it places the container (the shell
    // asks for services right after creating the modeler).
    this.#client.attachTo(this.#container);
    this.#replay = new StoryReplay({
      container: this.#container,
      extensions: this.#client.extensions,
      session: () => this.#sessions.live(),
      exportText: () => this.#client.exportText(),
    });
  }

  modeler(): CollaborativeDomainStoryModeler {
    const client = this.#client;
    return {
      meta: client.meta,
      elements: client.elements,
      interaction: client.interaction,
      extensions: client.extensions,
      appearance: appearanceSurface(
        () => this.#container,
        domainStorytellingNotation.themes,
        () => this.#destroyed,
      ),
      diagram: {
        container: this.#container,
        get: ((name: string, strict?: boolean) =>
          strict === false
            ? this.#sessions.live().get(name, false)
            : this.#sessions.live().get(name)) as DomainStoryDiagram["get"],
      },
      storyProperties: () => this.#propertiesModeling().read(),
      showStoryProperties: (chrome) =>
        this.#showDialog(chrome, (story) =>
          new StoryPropertiesDialog(story, this.#propertiesModeling()).open(),
        ),
      showStoryIcons: (chrome) =>
        this.#showDialog(chrome, (story) =>
          new StoryIconsDialog(
            story,
            new StoryIconSet({
              extensions: this.#client.extensions,
              session: () => this.#sessions.live(),
              asOneChange: (edit) => this.#contentChanges.asOne(edit),
            }),
          ).open(),
        ),
      replay: {
        isPossible: () => !this.#destroyed && this.#replay.isPossible(),
        isRunning: () => this.#replay.isRunning(),
        start: (chrome) => {
          if (!this.#destroyed) this.#replay.start(chrome);
        },
        stop: () => this.#replay.stop(),
      },
      attachTo: (host) => this.#attachTo(host),
      importText: (text) => this.#importText(text),
      exportText: () => client.exportText(),
      onContentChanged: (listener) => this.#contentChanges.subscribe(listener),
      getViewState: () => client.getViewState(),
      setViewState: (viewState) => client.setViewState(viewState),
      contentBounds: () => client.contentBounds(),
      isReadOnly: () => client.isReadOnly(),
      setReadOnly: (readOnly) => this.#setReadOnly(readOnly),
      destroy: () => this.#destroy(),
    };
  }

  #attachTo(host: unknown): void {
    if (this.#destroyed) throw new Error("The domain story modeler is destroyed");
    if (this.#attached) throw new Error("The domain story modeler is attached already");
    if (!(host instanceof HTMLElement))
      throw new TypeError("Attach the modeler to an HTML element");
    host.appendChild(this.#container);
    this.#attached = true;
  }

  // egon-core refuses a blank text, since a file is blank for a moment while a program rewrites it;
  // the suite's hosts open a blank file as the new, empty story.
  async #importText(text: string): Promise<ImportResult> {
    const blank = typeof text === "string" && text.trim() === "";
    try {
      const result = await this.#client.importText(blank ? EMPTY_DOCUMENT : text);
      this.#dialog.close();
      return result;
    } finally {
      this.#replay.follow();
    }
  }

  #setReadOnly(readOnly: boolean): void {
    this.#client.setReadOnly(readOnly);
    if (readOnly) this.#dialog.close();
  }

  #propertiesModeling(): StoryPropertiesModeling {
    return this.#sessions.live().get<StoryPropertiesModeling>("storyPropertiesModeling");
  }

  #showDialog(
    chrome: DialogChrome,
    open: (chrome: DialogChrome & Pick<ChromeDialogOptions, "focusFallback">) => ChromeDialog,
  ): void {
    if (this.#destroyed || this.#client.isReadOnly()) return;
    const { container } = chrome;
    this.#dialog.show(() =>
      open({
        container,
        openDialog: (options) => chrome.openDialog(options),
        focusFallback: () => this.#sessions.live().get<Canvas>("canvas").focus(),
      }),
    );
  }

  #destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#contentChanges.stop();
    this.#dialog.close();
    this.#replay.destroy();
    this.#client.destroy();
    this.#container.remove();
  }

  static #egonOptions(
    options: DomainStoryModelerOptions,
    liveSessionModule: ModuleDeclaration,
  ): CollaborativeClientOptions {
    return {
      ...(options.fitOnImport === undefined ? {} : { fitOnImport: options.fitOnImport }),
      ...(options.freeArea === undefined ? {} : { freeArea: options.freeArea }),
      ...(options.undoRedoKeys === undefined ? {} : { undoRedoKeys: options.undoRedoKeys }),
      additionalModules: [
        liveSessionModule,
        STORY_MODULE,
        { "config.contextPadPlacement": ["value", { freeArea: options.freeArea }] },
        ...(options.additionalModules ?? []),
      ],
    };
  }

  static #createContainer(): HTMLElement {
    const container = document.createElement("div");
    container.classList.add(CONTAINER_CLASS);
    Object.assign(container.style, { position: "relative", width: "100%", height: "100%" });
    return container;
  }
}

/**
 * egon-core's collaborative modeler for the suite: the contract with `elements`, `interaction`,
 * `contentBounds`, egon-core's `extensions` and its read-only lock (`setReadOnly`, `isReadOnly`),
 * plus the live `diagram` injector, `appearance` and a blank text read as the empty story.
 */
export function createCollaborativeModeler(
  options: DomainStoryModelerOptions = {},
): CollaborativeDomainStoryModeler {
  return new StoryMount(options, createEgonModeler).modeler();
}

/**
 * egon-core's viewer (`meta.editable === false`), read-only for good and without the palette and
 * the context pad, with the same additions as the modeler.
 */
export function createCollaborativeViewer(
  options: DomainStoryModelerOptions = {},
): CollaborativeDomainStoryModeler {
  return new StoryMount(options, createEgonViewer).modeler();
}
