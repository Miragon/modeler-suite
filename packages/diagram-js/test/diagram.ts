import Diagram from "diagram-js";
import CommandModule from "diagram-js/lib/command";
import ModelingModule from "diagram-js/lib/features/modeling";
import RulesModule from "diagram-js/lib/features/rules";
import type { ModuleDeclaration } from "didi";

/** A diagram-js canvas in jsdom with the command stack, rules and modeling, plus `modules`. */
export function diagramWith(...modules: ModuleDeclaration[]): Diagram {
  const container = document.createElement("div");
  document.body.append(container);
  return new Diagram({
    canvas: { container },
    modules: [CommandModule, RulesModule, ModelingModule, ...modules],
  });
}
