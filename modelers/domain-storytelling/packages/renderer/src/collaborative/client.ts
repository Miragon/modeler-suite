import {
  createCollaborativeModeler as createEgonClient,
  type CollaborativeClientWithExtensions,
} from "egon-core/collaborative";
import type {
  AppearanceSurface,
  CollaborativeModelerOptions,
  ImportResult,
  ModelerMeta,
} from "@miragon/modeler-api";
import { appearanceSurface } from "@miragon/modeler-diagram-js";
import { EMPTY_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector, ModuleDeclaration } from "didi";
import { storyPaletteModule } from "../palette/index.js";
import { storyReadOnlyModule } from "../read-only/index.js";
import { HostServices, ImportEvents } from "./host-view.js";
import { LiveSessions } from "./live-session.js";
import { STORY_CLIENT_STATE, type StoryClientState } from "../model/index.js";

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

/** egon-core's collaborative client with what the suite's hosts need beside the contract. */
export interface CollaborativeDomainStoryModeler extends CollaborativeClientWithExtensions {
  readonly diagram: DomainStoryDiagram;
  /** `themes` are the notation's; `set` writes the mode on `diagram.container`. */
  readonly appearance: AppearanceSurface;
  /** A blank text (empty, or white space only) imports as the empty story, `EMPTY_DOCUMENT`. */
  importText(text: string): Promise<ImportResult>;
}

/** The class on `diagram.container`, and the one a viewer adds, which hides the editing chrome. */
export const CONTAINER_CLASS = "domain-storytelling";
export const VIEWER_CLASS = "domain-storytelling--viewer";

/**
 * egon-core shows an imported file's EGN version in a box of its own in the canvas's bottom right
 * corner, where the shell's zoom panel stands; the suite's chrome is the shell's, so it shows none.
 */
const NO_VERSION_BANNER = Object.freeze({ show: () => undefined, hide: () => undefined });

/** One client of egon-core in its container, as the suite's hosts mount it. */
class StoryMount {
  readonly #container: HTMLElement;
  readonly #sessions: LiveSessions;
  readonly #client: CollaborativeClientWithExtensions;
  readonly #hostServices = new HostServices();
  #attached = false;
  #destroyed = false;

  constructor(
    private readonly options: DomainStoryModelerOptions,
    private readonly editable: boolean,
  ) {
    this.#container = StoryMount.#createContainer(editable);
    const state: StoryClientState = {
      readOnly: !editable,
      lockedForGood: !editable,
      freeArea: options.freeArea,
    };
    this.#sessions = new LiveSessions(this.#container);
    this.#client = createEgonClient(
      this.#egonOptions([this.#sessions.module, this.#storyModule(state)]),
    );
    // Attached at once, so a host reaches the diagram before it places the container (the shell
    // asks for services right after creating the modeler).
    this.#client.attachTo(this.#container);
  }

  modeler(): CollaborativeDomainStoryModeler {
    const client = this.#client;
    const meta: ModelerMeta = this.editable
      ? client.meta
      : Object.freeze({ ...client.meta, editable: false });
    return {
      meta,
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
          this.#hostService(name, strict !== false)) as DomainStoryDiagram["get"],
      },
      attachTo: (host) => this.#attachTo(host),
      importText: (text) => this.#importText(text),
      exportText: () => client.exportText(),
      onContentChanged: (listener) => client.onContentChanged(listener),
      getViewState: () => client.getViewState(),
      setViewState: (viewState) => client.setViewState(viewState),
      contentBounds: () => client.contentBounds(),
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

  #importText(text: string): Promise<ImportResult> {
    const blank = typeof text === "string" && text.trim() === "";
    return new ImportEvents(() => this.#liveService<EventBus>("eventBus")).around(() =>
      this.#client.importText(blank ? EMPTY_DOCUMENT : text),
    );
  }

  #destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#client.destroy();
    this.#container.remove();
  }

  #liveService<T>(name: string): T | undefined {
    if (this.#destroyed) return undefined;
    try {
      return this.#sessions.live().get<T>(name, false);
    } catch {
      return undefined;
    }
  }

  #hostService(name: string, strict: boolean): unknown {
    const injector: Injector = this.#sessions.live();
    const service: unknown = strict ? injector.get(name) : injector.get(name, false);
    return this.#hostServices.get(injector, name, service);
  }

  #storyModule(state: StoryClientState): ModuleDeclaration {
    return {
      __depends__: [storyReadOnlyModule, storyPaletteModule],
      [STORY_CLIENT_STATE]: ["value", state],
      domainStoryVersionBanner: ["value", NO_VERSION_BANNER],
    };
  }

  #egonOptions(modules: ModuleDeclaration[]) {
    const { options } = this;
    return {
      ...(options.fitOnImport === undefined ? {} : { fitOnImport: options.fitOnImport }),
      ...(options.freeArea === undefined ? {} : { freeArea: options.freeArea }),
      ...(options.undoRedoKeys === undefined ? {} : { undoRedoKeys: options.undoRedoKeys }),
      additionalModules: [...modules, ...(options.additionalModules ?? [])],
    };
  }

  static #createContainer(editable: boolean): HTMLElement {
    const container = document.createElement("div");
    container.classList.add(CONTAINER_CLASS);
    if (!editable) container.classList.add(VIEWER_CLASS);
    Object.assign(container.style, { position: "relative", width: "100%", height: "100%" });
    return container;
  }
}

/**
 * egon-core's collaborative modeler for the suite: the contract with `elements`, `interaction`,
 * `contentBounds` and egon-core's `extensions`, plus the live `diagram` injector, `appearance`,
 * the edit lock (`diagram.get<StoryReadOnly>("domainStoryReadOnly")`), creation from the keyboard
 * and a blank text read as the empty story.
 */
export function createCollaborativeModeler(
  options: DomainStoryModelerOptions = {},
): CollaborativeDomainStoryModeler {
  return new StoryMount(options, true).modeler();
}

/**
 * The same canvas as a viewer (`meta.editable === false`): locked for good, without the palette
 * and the context pad (the stylesheet hides them), so it never changes the story it shows.
 */
export function createCollaborativeViewer(
  options: DomainStoryModelerOptions = {},
): CollaborativeDomainStoryModeler {
  return new StoryMount(options, false).modeler();
}
