/** A small, finished diagram of the notation: the web app's "Show example" and "New Diagram from Example". */
export const EXAMPLE_DIAGRAM = `title Order fulfilment
node order "Place order" [40, 40]
node pay "Take payment" [280, 40]
node pick "Pick items" [520, 40]
node ship "Ship parcel" [520, 200]
`;

/** A document the example is inserted into. */
export class DiagramExample {
  constructor(private readonly text: string) {}

  /** The example after what the text already holds (an empty text: just the example). */
  insertedIntoDocument(): string {
    if (this.text.trim() === '') return EXAMPLE_DIAGRAM;
    return `${this.text.replace(/\s*$/, '')}\n${EXAMPLE_DIAGRAM.replace(/^title .*\n/, '')}`;
  }
}
