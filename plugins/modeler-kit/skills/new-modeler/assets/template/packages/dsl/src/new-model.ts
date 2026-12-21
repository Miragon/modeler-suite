import { createEmptyDocument } from '@miragon/__NOTATION__-schema-model';
import { serializeText } from './text-format.js';

/**
 * A new, empty diagram with a title. Its text is exactly what `serializeText` writes for it, so the
 * first save changes nothing. The title becomes one line: a line break would start a second
 * statement.
 */
export class NewDiagram {
  readonly #oneLineTitle: string;

  constructor(title: string) {
    this.#oneLineTitle = title.replace(/[\s\p{Cc}]+/gu, ' ').trim();
  }

  text(): string {
    return serializeText(createEmptyDocument(this.#oneLineTitle));
  }
}
