import type { CanvasFacts } from "./webview.js";

/** The saved text rounds a position (Wardley Maps to three decimals of the plot), and the probe rounds it to whole pixels again. */
const POSITION_TOLERANCE_PX = 2;

type Position = readonly [x: number, y: number];

/** What the webview's canvas showed at one moment: its shapes, connections and positions. */
export class CanvasSnapshot {
  private constructor(private readonly facts: CanvasFacts) {}

  static of(facts: CanvasFacts): CanvasSnapshot {
    return new CanvasSnapshot(facts);
  }

  /**
   * Whether a canvas shows the edit again: `similar` to the edited one, or exactly the same where
   * the edit moved no shape further than the tolerance, which would let a canvas without the edit
   * pass.
   */
  static showsEdit(original: CanvasFacts, edited: CanvasFacts): (facts: CanvasFacts) => boolean {
    const exact = CanvasSnapshot.of(original).similar(edited);
    return (facts) =>
      exact ? CanvasSnapshot.of(facts).same(edited) : CanvasSnapshot.of(facts).similar(edited);
  }

  same(other: CanvasFacts): boolean {
    return (
      this.facts.shapes === other.shapes &&
      this.facts.connections === other.connections &&
      this.facts.positions.join(";") === other.positions.join(";")
    );
  }

  /**
   * The same shapes and connections with every shape within two pixels of one of the other
   * canvas's. A canvas read after the edit holds the positions the gesture left, one read after the
   * document came back holds those of the saved text, and the text rounds.
   */
  similar(other: CanvasFacts): boolean {
    const facts = this.facts;
    if (facts.shapes !== other.shapes || facts.connections !== other.connections) return false;
    if (facts.positions.length !== other.positions.length) return false;
    return CanvasSnapshot.pairsOneToOne(
      facts.positions.map(CanvasSnapshot.positionOf),
      other.positions.map(CanvasSnapshot.positionOf),
    );
  }

  describe(): string {
    return `${this.facts.shapes} shapes and ${this.facts.connections} connections`;
  }

  private static positionOf(text: string): Position {
    const [x = "0", y = "0"] = text.split(",");
    return [Number(x), Number(y)];
  }

  private static withinTolerance(first: Position, second: Position): boolean {
    return (
      Math.abs(first[0] - second[0]) <= POSITION_TOLERANCE_PX &&
      Math.abs(first[1] - second[1]) <= POSITION_TOLERANCE_PX
    );
  }

  /**
   * Whether every first position can take a second one within the tolerance, each used once. A sort
   * order cannot pair them: rounding can swap two shapes of nearly the same column, and then the
   * sorted lists put different shapes side by side.
   */
  private static pairsOneToOne(first: readonly Position[], second: readonly Position[]): boolean {
    const partnerOf = new Map<number, number>();
    const pair = (index: number, visited: Set<number>): boolean => {
      for (let candidate = 0; candidate < second.length; candidate++) {
        if (
          visited.has(candidate) ||
          !CanvasSnapshot.withinTolerance(first[index]!, second[candidate]!)
        )
          continue;
        visited.add(candidate);
        const taken = partnerOf.get(candidate);
        if (taken === undefined || pair(taken, visited)) {
          partnerOf.set(candidate, index);
          return true;
        }
      }
      return false;
    };
    return first.every((_, index) => pair(index, new Set()));
  }
}
