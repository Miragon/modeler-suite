import { execFile } from "node:child_process";
import { promisify } from "node:util";

/**
 * An app's production build, run with Node in the app's folder the first time a test asks for it
 * and then shared by every later test of the worker.
 */
export class ProductionBuild {
  readonly #folder: string;
  readonly #nodeArguments: readonly string[];
  #built: Promise<unknown> | undefined;

  constructor(folder: string, nodeArguments: readonly string[]) {
    this.#folder = folder;
    this.#nodeArguments = nodeArguments;
  }

  /** Resolves once the build ran, the first call starts it. */
  async ready(): Promise<void> {
    this.#built ??= promisify(execFile)(process.execPath, [...this.#nodeArguments], {
      cwd: this.#folder,
    });
    await this.#built;
  }
}
