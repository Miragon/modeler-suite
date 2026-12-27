import type CommandHandler from "diagram-js/lib/command/CommandHandler.js";
import type CommandStack from "diagram-js/lib/command/CommandStack.js";
import type { ElementLike } from "diagram-js/lib/core/Types.js";

/** The command name `PropertyCommands` registers unless a modeler names another. */
export const SET_PROPERTIES_COMMAND = "element.updateProperties";

/**
 * What one property command changes: the context a modeler's command interceptor reads in
 * `preExecute` of the command (a behaviour that joins the change as one undo step).
 */
export interface PropertyChange {
  readonly element: ElementLike;
  readonly properties: Readonly<Record<string, unknown>>;
}

/** The change and what it found before, for its revert. */
interface RevertiblePropertyChange extends PropertyChange {
  oldProperties?: Record<string, unknown>;
}

const GEOMETRY_KEYS: ReadonlySet<string> = new Set(["x", "y", "width", "height"]);

/**
 * The undoable change of any properties of one element: `undefined` deletes a property. A change
 * of its box marks its connections changed too, which are cropped against that box when drawn.
 */
class PropertyCommand implements CommandHandler {
  execute(context: RevertiblePropertyChange): ElementLike[] {
    const target = context.element as unknown as Record<string, unknown>;
    const old: Record<string, unknown> = {};
    for (const key of Object.keys(context.properties)) {
      old[key] = target[key];
      PropertyCommand.#setOrDelete(target, key, context.properties[key]);
    }
    context.oldProperties = old;
    return PropertyCommand.#changedElements(context.element, Object.keys(context.properties));
  }

  revert(context: RevertiblePropertyChange): ElementLike[] {
    const target = context.element as unknown as Record<string, unknown>;
    const old = context.oldProperties ?? {};
    for (const key of Object.keys(old)) PropertyCommand.#setOrDelete(target, key, old[key]);
    return PropertyCommand.#changedElements(context.element, Object.keys(old));
  }

  static #setOrDelete(target: Record<string, unknown>, key: string, value: unknown): void {
    if (value === undefined) delete target[key];
    else target[key] = value;
  }

  static #changedElements(element: ElementLike, changedKeys: readonly string[]): ElementLike[] {
    if (!changedKeys.some((key) => GEOMETRY_KEYS.has(key))) return [element];
    const connected = element as { incoming?: ElementLike[]; outgoing?: ElementLike[] };
    return [element, ...(connected.incoming ?? []), ...(connected.outgoing ?? [])];
  }
}

/**
 * The one writer of an element's properties: a modeling class keeps it private and offers one
 * method per intent (`setColor`, `rename`), so no other code changes an element through it.
 */
export class PropertyCommands {
  readonly #commandStack: CommandStack;
  readonly #command: string;

  constructor(commandStack: CommandStack, command = SET_PROPERTIES_COMMAND) {
    this.#commandStack = commandStack;
    this.#command = command;
    commandStack.registerHandler(command, PropertyCommand);
  }

  /** One undo step that sets `properties` on `element`. */
  set(element: ElementLike, properties: Readonly<Record<string, unknown>>): void {
    const change: PropertyChange = { element, properties };
    this.#commandStack.execute(this.#command, change as unknown as Record<string, unknown>);
  }
}
