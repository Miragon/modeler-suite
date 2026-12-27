import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Connection, Shape } from "diagram-js/lib/model/Types";
import { describe, expect, it } from "vitest";
import { PropertyCommands, SET_PROPERTIES_COMMAND } from "../../src/index.js";
import { diagramWith } from "../diagram.js";

function setUp(command?: string) {
  const diagram = diagramWith();
  const canvas = diagram.get<Canvas>("canvas");
  const factory = diagram.get<ElementFactory>("elementFactory");
  const modeling = diagram.get<Modeling>("modeling");
  const commandStack = diagram.get<CommandStack>("commandStack");
  const root = factory.createRoot({ id: "root" });
  canvas.setRootElement(root);
  const source = canvas.addShape(
    factory.createShape({ id: "a", x: 0, y: 0, width: 100, height: 80 }),
  ) as Shape;
  const target = canvas.addShape(
    factory.createShape({ id: "b", x: 300, y: 0, width: 100, height: 80 }),
  ) as Shape;
  const arrow = modeling.connect(source, target) as Connection;
  const changed: string[][] = [];
  diagram
    .get<EventBus>("eventBus")
    .on("elements.changed", (event: { elements: { id: string }[] }) => {
      changed.push(event.elements.map((element) => element.id).sort());
    });
  const commands = new PropertyCommands(commandStack, command);
  return {
    commands,
    commandStack,
    changed,
    source: source as Shape & Record<string, unknown>,
    arrow,
  };
}

describe("PropertyCommands", () => {
  it("sets properties in one undo step and deletes one set to undefined", () => {
    const { commands, commandStack, source } = setUp();
    commands.set(source, { name: "Order placed" });
    commands.set(source, { name: undefined, color: "#fff" });
    expect("name" in source).toBe(false);
    expect(source["color"]).toBe("#fff");
    commandStack.undo();
    expect(source["name"]).toBe("Order placed");
    expect("color" in source).toBe(false);
    commandStack.undo();
    expect("name" in source).toBe(false);
  });

  it("marks the connections changed when the box changes, on execute and on revert", () => {
    const { commands, commandStack, changed, source, arrow } = setUp();
    changed.length = 0;
    commands.set(source, { width: 150 });
    commandStack.undo();
    commands.set(source, { name: "x" });
    expect(changed).toEqual([["a", arrow.id].sort(), ["a", arrow.id].sort(), ["a"]]);
  });

  it("registers under the default command name, or the one a modeler names", () => {
    for (const [name, given] of [
      [SET_PROPERTIES_COMMAND, undefined],
      ["stickies.update", "stickies.update"],
    ] as const) {
      const { commandStack, source } = setUp(given);
      commandStack.execute(name, { element: source, properties: { name } });
      expect(source["name"]).toBe(name);
    }
  });
});
