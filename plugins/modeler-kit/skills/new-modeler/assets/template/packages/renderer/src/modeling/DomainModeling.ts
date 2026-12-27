import type CommandStack from 'diagram-js/lib/command/CommandStack';
import type ElementRegistry from 'diagram-js/lib/core/ElementRegistry';
import type { Element } from 'diagram-js/lib/model/Types';
import { PropertyCommands } from '@miragon/modeler-diagram-js';
import { ROOT_ID, type RootBusinessObject } from '../io/index.js';
import type { NodeShape } from '../model/index.js';

type DiagramRoot = Element & { businessObject?: RootBusinessObject };

/**
 * The notation's own edits, one method per intent. Every document change goes through the command
 * stack, so it is undoable and reaches a host as a `commandStack.changed` (law L3): document
 * settings such as the title included, never an event of their own. The property command stays
 * private, so no other code changes an element through it.
 */
export default class DomainModeling {
  static $inject = ['commandStack', 'elementRegistry'];

  readonly #properties: PropertyCommands;

  constructor(
    commandStack: CommandStack,
    private readonly elementRegistry: ElementRegistry,
  ) {
    this.#properties = new PropertyCommands(commandStack);
  }

  updateLabel(element: NodeShape, label: string): void {
    if (label === element.elementLabel) return;
    this.#properties.set(element, { elementLabel: label });
  }

  getTitle(): string | undefined {
    return this.root()?.businessObject?.title;
  }

  /** A document setting: one undoable command on the root's business object. */
  setTitle(title: string): void {
    const root = this.root();
    const data = root?.businessObject;
    if (!root || !data || data.title === title) return;
    this.#properties.set(root, { businessObject: { ...data, title } });
  }

  private root(): DiagramRoot | undefined {
    return this.elementRegistry.get(ROOT_ID) as DiagramRoot | undefined;
  }
}
