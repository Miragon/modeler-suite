import { Topology } from "./topology.js";

/**
 * A new, empty team topology with a title. Its text is exactly what `Topology.text()` writes for
 * it, so the first save of a model created from it changes nothing. The title becomes one line:
 * each run of white space, control characters and broken surrogate halves becomes one space.
 */
export class NewTopology {
  readonly #oneLineTitle: string;

  constructor(title: string) {
    this.#oneLineTitle = title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  }

  text(): string {
    return Topology.empty(this.#oneLineTitle).text();
  }
}
