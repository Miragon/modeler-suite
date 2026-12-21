/**
 * The runtime behind a board this package made. Not exported from the entry: a host drives a
 * board through the contract, and only tests read a mounted board's runtime, through the
 * package's `./testing` entry.
 */
import type { CollaborativeModeler } from "@miragon/modeler-api";
import type { BoardRuntime } from "./board-context.js";

/**
 * The runtimes behind the boards this package made.
 */
class BoardRuntimes {
  readonly #runtimes = new WeakMap<CollaborativeModeler, BoardRuntime>();

  /** called once by createCollaborativeModeler, before it returns */
  register(modeler: CollaborativeModeler, runtime: BoardRuntime): void {
    this.#runtimes.set(modeler, runtime);
  }

  get(modeler: CollaborativeModeler): BoardRuntime | undefined {
    return this.#runtimes.get(modeler);
  }
}

export const boardRuntimes = new BoardRuntimes();

/** the runtime behind a modeler this package made; throws for any other object */
export function boardRuntimeOf(modeler: CollaborativeModeler): BoardRuntime {
  const runtime = boardRuntimes.get(modeler);
  if (runtime === undefined) throw new Error("boardRuntimeOf: not a board this package made");
  return runtime;
}
