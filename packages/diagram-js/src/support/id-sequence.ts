/** Ids unique in the document for what one kind of widget draws: `<prefix>-1`, `<prefix>-2`, … */
export class IdSequence {
  #last = 0;

  constructor(private readonly prefix: string) {}

  next(): string {
    this.#last += 1;
    return `${this.prefix}-${this.#last}`;
  }
}
