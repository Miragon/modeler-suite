import { slug } from "./lexer.js";

/** Ids from names, unique within one parse: `cmp_tea`, then `cmp_tea_2`. */
export class IdAllocator {
  readonly #used = new Set<string>();
  alloc(prefix: string, label: string): string {
    const base = `${prefix}_${slug(label)}`;
    let id = base;
    let i = 2;
    while (this.#used.has(id)) id = `${base}_${i++}`;
    this.#used.add(id);
    return id;
  }
}
