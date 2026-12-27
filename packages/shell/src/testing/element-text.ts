import type { ElementFacts } from "./page-tools.js";

/**
 * The text of an element's facts as the kit compares it.
 */
export class ElementText {
  constructor(private readonly element: ElementFacts) {}

  /** The element's name as assistive technology reads it: its `aria-label`, else its text. */
  name(): string {
    return ElementText.normalize(this.element.attributes["aria-label"] ?? this.element.text);
  }

  /** Text as the kit compares it: every run of white space one space, trimmed. */
  static normalize(text: string): string {
    return text.replace(/\s+/g, " ").trim();
  }
}
