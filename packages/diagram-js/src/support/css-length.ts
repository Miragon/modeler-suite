/** A viewer's `width` or `height` option as CSS: a number counts in pixels, a string is CSS as it is. */
export class CssLength {
  private constructor(private readonly value: number | string) {}

  static of(value: number | string): string {
    return new CssLength(value).toString();
  }

  toString(): string {
    return typeof this.value === "number" ? `${this.value}px` : this.value;
  }
}
