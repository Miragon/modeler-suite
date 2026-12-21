import DiagramExport from "diagram-js";
import CommandExport from "diagram-js/lib/command/index.js";
import PaletteExport from "diagram-js/lib/features/palette/index.js";
import type { ModuleDeclarationLike } from "../../src/diagram-js/types.js";

/*
 * diagram-js itself for the tests that run a real diagram: its `Diagram` and the modules they add.
 */

/** A diagram-js `Diagram` as the tests use it. */
export interface DiagramLike {
  get<T>(name: string): T;
  destroy(): void;
}

type DiagramConstructor = new (options: {
  canvas: { container: HTMLElement };
  modules: ModuleDeclarationLike[];
}) => DiagramLike;

// diagram-js ships ESM without "type": "module": NodeNext types its default exports as CommonJS
// namespaces, while Vitest loads the real ES modules.
function esDefault<T>(module: unknown): T {
  return ((module as { default?: T }).default ?? module) as T;
}

export const Diagram = esDefault<DiagramConstructor>(DiagramExport);
export const CommandModule = esDefault<ModuleDeclarationLike>(CommandExport);
export const PaletteModule = esDefault<ModuleDeclarationLike>(PaletteExport);
