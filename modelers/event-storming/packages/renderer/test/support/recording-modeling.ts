import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import { EventStormingModeling } from "../../src/modeling/index.js";

export interface ModelingCalls {
  /** Each `updateLabel(element, label)`, which the harness records instead of running. */
  readonly updateLabel: unknown[][];
  /** Each property command the modeling ran, as `[element, properties]`. */
  readonly updateProperties: unknown[][];
}

/**
 * The renderer's modeling on a command stack that records instead of applying: a test sees the
 * one property command each intent (a note's commit, an arrow's annotation) becomes.
 */
export function recordingModeling(): { modeling: EventStormingModeling; calls: ModelingCalls } {
  const calls: ModelingCalls = { updateLabel: [], updateProperties: [] };
  const commandStack = {
    registerHandler: () => {},
    execute: (_command: string, context: { element: unknown; properties: unknown }) =>
      calls.updateProperties.push([context.element, context.properties]),
  } as unknown as CommandStack;
  const modeling = new EventStormingModeling(
    commandStack,
    {} as Canvas,
    {} as ElementRegistry,
    {} as EventBus,
  );
  modeling.updateLabel = (...args: unknown[]) => void calls.updateLabel.push(args);
  return { modeling, calls };
}
