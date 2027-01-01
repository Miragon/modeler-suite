import type { FreeAreaInsets } from "@miragon/modeler-api";
import {
  StoryReading,
  type StorySentence,
} from "@miragon/domain-storytelling-schema-model/notation";
import { ChromeElement } from "@miragon/modeler-diagram-js";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import type { CollaborativeExtensions } from "egon-core/collaborative";
import { ReplayBar, type ReplayState } from "./ReplayBar.js";
import type { ReplayChrome } from "./replay-chrome.js";
import { ReplayKeys, type ReplayControls } from "./ReplayKeys.js";
import { ReplaySelection } from "./ReplaySelection.js";
import { ReplayViewport } from "./ReplayViewport.js";
import { ToastStack } from "./ToastStack.js";

/** egon-core ends a replay on this event at diagram-js's default priority, 1000. */
const AFTER_EGON_CORE = 500;

/** The story a replay tells: its client and the live editor session that draws it. */
export interface ReplayedStory {
  readonly container: HTMLElement;
  readonly extensions: CollaborativeExtensions;
  session(): Injector;
  exportText(): string;
}

/** What stands on the canvas while a replay runs. */
interface RunningReplay {
  readonly chrome: ReplayChrome;
  readonly bar: ReplayBar;
  readonly keys: ReplayKeys;
  readonly selection: ReplaySelection;
  readonly sentences: readonly StorySentence[];
  readonly toasts: ToastStack;
  readonly resizes: ResizeObserver;
  readonly eventBus: EventBus;
}

/**
 * Tells the story sentence by sentence: egon-core's headless replay with a bar, keys, a view that
 * follows and an announcement of each sentence. It changes no document and no export.
 *
 * egon-core's collaborative client reports no `replay.changed`. A replay ends with every command,
 * undo and redo, with an import and with the client, so the bar reads the state again after the
 * session's `commandStack.changed`, and the mount calls `follow` after an import.
 */
export class StoryReplay {
  readonly #story: ReplayedStory;
  /** Stays on the canvas, empty between replays: a region that comes with its text is not read. */
  readonly #announcer = ChromeElement.of("div", "story-replay-announcer");
  #running: RunningReplay | undefined;

  constructor(story: ReplayedStory) {
    this.#story = story;
    this.#announcer.setAttribute("role", "status");
    story.container.append(this.#announcer);
  }

  /** Whether the story has a numbered activity, so there is something to tell. */
  isPossible(): boolean {
    return this.#sentences().length > 0;
  }

  isRunning(): boolean {
    return this.#running !== undefined;
  }

  /** Tells the story from its first sentence, also a read-only one. */
  start(chrome: ReplayChrome): void {
    this.stop();
    if (!this.#story.extensions.startReplay().active) return;
    chrome.menu.close();
    const running = (this.#running = this.#open(chrome));
    this.follow();
    running.bar.focus();
  }

  stop(): void {
    if (this.#running) this.#show(this.#story.extensions.stopReplay());
  }

  /** Shows where the replay stands, or takes the bar away once it is over. */
  follow(): void {
    if (this.#running) this.#show(this.#story.extensions.getReplayState());
  }

  /** Leaves the replay to the client, which ends it with itself. */
  destroy(): void {
    this.#close();
    this.#announcer.remove();
  }

  #open(chrome: ReplayChrome): RunningReplay {
    const { container, session } = this.#story;
    const controls = this.#controls();
    const bar = new ReplayBar(controls, chrome.tooltip);
    const eventBus = session().get<EventBus>("eventBus");
    eventBus.on("commandStack.changed", AFTER_EGON_CORE, this.#follow);
    const resizes = new ResizeObserver(this.#onResize);
    resizes.observe(container);
    const toasts = new ToastStack(chrome.root);
    if (toasts.element) resizes.observe(toasts.element);
    container.append(bar.element);
    return {
      chrome,
      bar,
      keys: new ReplayKeys(container, bar.element, session, controls),
      selection: new ReplaySelection(session()),
      sentences: this.#sentences(),
      toasts,
      resizes,
      eventBus,
    };
  }

  #controls(): ReplayControls {
    const { extensions } = this.#story;
    return {
      previous: () => this.#show(extensions.previousReplayStep()),
      next: () => this.#show(extensions.nextReplayStep()),
      first: () => this.#show(extensions.seekReplayStep(0)),
      last: () => this.#show(extensions.seekReplayStep(extensions.getReplayState().stepCount - 1)),
      showGroups: (shown) => this.#show(extensions.setReplayShowGroups(shown)),
      exit: () => this.stop(),
    };
  }

  #show(state: ReplayState): void {
    const running = this.#running;
    if (!running) return;
    if (!state.active) {
      this.#end(running);
      return;
    }
    running.bar.show(state);
    running.selection.dropHidden();
    this.#announce(state, running.sentences);
    this.#arrange(running);
  }

  #announce(
    { stepIndex, stepCount, sequenceNumber }: ReplayState,
    sentences: readonly StorySentence[],
  ): void {
    const told = sentences.filter(({ number }) => number === sequenceNumber);
    const place = `Sentence ${(stepIndex ?? 0) + 1} of ${stepCount}`;
    const announcement = [place, ...told.map(({ text }) => text)].join(". ");
    if (this.#announcer.textContent !== announcement) this.#announcer.textContent = announcement;
  }

  #arrange({ chrome, bar, toasts }: RunningReplay): void {
    const chromeInsets = chrome.fitInsets();
    const insets: FreeAreaInsets = {
      ...chromeInsets,
      bottom: Math.max(chromeInsets.bottom, toasts.clearance(this.#story.container)),
    };
    bar.place(insets);
    new ReplayViewport(this.#canvas()).revealCurrentSentence(insets, bar.element);
  }

  readonly #follow = (): void => this.follow();

  /**
   * After the canvas or the toasts changed their size: in the next frame, once the chrome has
   * placed its own rows and fitted the story again.
   */
  readonly #onResize = (): void => {
    requestAnimationFrame(() => {
      if (this.#running) this.#arrange(this.#running);
    });
  };

  /** Hands the focus back to the canvas if the bar had it. */
  #end({ bar }: RunningReplay): void {
    const hadFocus = bar.hasFocus();
    this.#close();
    if (hadFocus) this.#canvas().focus();
  }

  #close(): void {
    const running = this.#running;
    if (!running) return;
    this.#running = undefined;
    running.eventBus.off("commandStack.changed", this.#follow);
    running.selection.detach();
    running.resizes.disconnect();
    running.keys.detach();
    running.bar.remove();
    this.#announcer.textContent = "";
  }

  #sentences(): readonly StorySentence[] {
    return new StoryReading(this.#story.exportText())
      .sentences()
      .filter(({ number }) => number !== undefined);
  }

  #canvas(): Canvas {
    return this.#story.session().get<Canvas>("canvas");
  }
}
