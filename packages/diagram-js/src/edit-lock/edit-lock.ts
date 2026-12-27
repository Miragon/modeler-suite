import RuleProvider from "diagram-js/lib/features/rules/RuleProvider.js";
import type EventBus from "diagram-js/lib/core/EventBus.js";
import type { Injector } from "didi";

/** The reason `setReadOnly` sets: the host cannot save what the canvas would change. */
export const DOCUMENT_LOCK = "document";

/** Above every edit rule of a notation and of diagram-js, so the lock wins. */
const LOCK_PRIORITY = 5000;

/** What a modeler's lock is: its names, what it vetoes and what it ends when it comes. */
export interface EditLockSettings<Reason extends string> {
  /** Fired with an `EditLockChange` whenever a reason comes or goes, and when the marks show. */
  readonly changedEvent: string;
  /** The diagram-js rules the lock vetoes (`shape.move`, `elements.delete`, …). */
  readonly editRules: readonly string[];
  /** Further events the lock answers with `false` (`copyPaste.pasteElements`, …). */
  readonly vetoedEvents?: readonly string[] | undefined;
  /** Reasons besides the document's, in the order `EditLockChange.reasons` lists them. */
  readonly otherReasons?: readonly Reason[] | undefined;
  /** Services whose `cancel()` ends what runs when the canvas locks (`dragging`, …). */
  readonly cancelOnLock?: readonly string[] | undefined;
  /** Services whose `close()` shuts what is open when the canvas locks (`contextPad`, …). */
  readonly closeOnLock?: readonly string[] | undefined;
}

/** The payload of a lock's `changedEvent`. */
export interface EditLockChange<Reason extends string = never> {
  /** Whether any reason locks the canvas. */
  readonly readOnly: boolean;
  /** Whether the document lock's marks show (`isReadOnlyShown()`). */
  readonly shown: boolean;
  /** Every reason that holds, the document's first. */
  readonly reasons: readonly (typeof DOCUMENT_LOCK | Reason)[];
}

export interface ReadOnlyOptions {
  /** How long the lock's marks wait (default 0); the lock itself holds at once. */
  readonly delayMs?: number | undefined;
}

interface Cancellable {
  cancel(): void;
}

interface Closable {
  close(): void;
}

/**
 * Locks every edit on the canvas while the host cannot save what the canvas would change (an
 * invalid file in an IDE host, guide §13.5), and for any other reason a modeler names (Wardley
 * Maps' explore mode). The rules veto what the settings name; the modeler's keys, tools and
 * editors ask `isReadOnly()`. Selection, zoom, pan, copy and export stay.
 *
 * Guide §13.5 shows the lock of an invalid import only after 800ms without a valid one, so typing
 * beside the canvas does not flicker: `delayMs` holds back the lock's marks
 * (`isReadOnlyShown()`), as the shell's `setReadOnly` does. Only the document lock has marks.
 *
 * Each modeler extends it with its own settings, under its own service name.
 */
export abstract class EditLock<Reason extends string = never> extends RuleProvider {
  readonly #bus: EventBus;
  readonly #injector: Injector;
  readonly #settings: EditLockSettings<Reason>;
  readonly #reasons = new Set<typeof DOCUMENT_LOCK | Reason>();
  #shown = false;
  #showTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(eventBus: EventBus, injector: Injector, settings: EditLockSettings<Reason>) {
    super(eventBus);
    this.#bus = eventBus;
    this.#injector = injector;
    this.#settings = settings;
    const veto = () => (this.isReadOnly() ? false : undefined);
    this.addRule([...settings.editRules], LOCK_PRIORITY, veto);
    for (const event of settings.vetoedEvents ?? []) eventBus.on(event, LOCK_PRIORITY, veto);
    eventBus.on("diagram.destroy", () => this.#stopShowTimer());
  }

  /** The event this lock fires with an `EditLockChange`. */
  get changedEvent(): string {
    return this.#settings.changedEvent;
  }

  /** Whether any reason locks the canvas. */
  isReadOnly(): boolean {
    return this.#reasons.size > 0;
  }

  /** Whether `reason` holds, whatever else locks the canvas. */
  isLockedBy(reason: typeof DOCUMENT_LOCK | Reason): boolean {
    return this.#reasons.has(reason);
  }

  /** Whether the document lock's marks show: from `setReadOnly(true)` on, or after its delay. */
  isReadOnlyShown(): boolean {
    return this.#shown;
  }

  /**
   * The document lock. `true` locks at once and shows the marks after `delayMs` (default 0); a call
   * while the delay runs keeps its timer, as typing sends one invalid import after the other.
   * `false` unlocks and takes the marks off at once; any other reason stays.
   */
  setReadOnly(readOnly: boolean, options?: ReadOnlyOptions): void {
    if (!readOnly) {
      this.#stopShowTimer();
      if (!this.#reasons.delete(DOCUMENT_LOCK)) return;
      this.#shown = false;
      this.#announce();
      return;
    }
    const locking = !this.#reasons.has(DOCUMENT_LOCK);
    if (locking) this.#addReason(DOCUMENT_LOCK);
    const delayMs = options?.delayMs ?? 0;
    const shownOrWaiting = this.#shown || this.#showTimer !== undefined;
    if (!shownOrWaiting && delayMs > 0) {
      this.#showTimer = setTimeout(() => {
        this.#showTimer = undefined;
        this.#shown = true;
        this.#announce();
      }, delayMs);
    }
    const showsNow = !shownOrWaiting && !(delayMs > 0);
    if (showsNow) this.#shown = true;
    if (locking || showsNow) this.#announce();
  }

  /** A lock of another reason, which has no marks and never ends with `setReadOnly(false)`. */
  setLock(reason: Reason, locked: boolean): void {
    if (locked === this.#reasons.has(reason)) return;
    if (locked) this.#addReason(reason);
    else this.#reasons.delete(reason);
    this.#announce();
  }

  #addReason(reason: typeof DOCUMENT_LOCK | Reason): void {
    const unlocked = !this.isReadOnly();
    this.#reasons.add(reason);
    if (unlocked) this.#endInteractions();
  }

  #announce(): void {
    const order: readonly (typeof DOCUMENT_LOCK | Reason)[] = [
      DOCUMENT_LOCK,
      ...(this.#settings.otherReasons ?? []),
    ];
    const change: EditLockChange<Reason> = {
      readOnly: this.isReadOnly(),
      shown: this.#shown,
      reasons: order.filter((reason) => this.#reasons.has(reason)),
    };
    this.#bus.fire(this.#settings.changedEvent, change);
  }

  #stopShowTimer(): void {
    clearTimeout(this.#showTimer);
    this.#showTimer = undefined;
  }

  /** What was already under way when the lock came must not land on the locked canvas. */
  #endInteractions(): void {
    for (const name of this.#settings.cancelOnLock ?? []) {
      this.#injector.get<Cancellable | null>(name, false)?.cancel();
    }
    for (const name of this.#settings.closeOnLock ?? []) {
      this.#injector.get<Closable | null>(name, false)?.close();
    }
  }
}
