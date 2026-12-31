/** What a batch did to the lanes and to what goes with them, one line for each team that is not where it was. */
import { cut } from "@miragon/modeler-operations";

import type { Box } from "./box.js";
import type { Scene } from "./scene.js";

export class LaneLog {
  readonly #said = new Map<string, string>();
  readonly #also: string[] = [];

  /** why an element stands where it does, or has another size; without that it went along with the lanes */
  did(id: string, line: string): void {
    this.#said.set(id, line);
  }

  /** what is to know of the new drawing besides */
  also(line: string): void {
    this.#also.push(line);
  }

  /** the lines of `also` */
  get besides(): readonly string[] {
    return this.#also;
  }

  /** by id; `boxes`: where everything stood before */
  lines(scene: Scene, boxes: ReadonlyMap<string, Box>): Map<string, string> {
    const lines = new Map<string, string>();
    for (const [id, box] of scene.given) {
      const was = boxes.get(id);
      if (was?.is(box)) continue;
      const said = this.#said.get(id);
      if (said !== undefined) lines.set(id, said);
      // what becomes of any other interaction its own lines say (triangles.ts, follow.ts)
      else if (scene.kindOf(id) !== "interaction")
        lines.set(id, `moved ${cut(id)} ${LaneLog.#way(was ?? box, box)} with the lanes`);
    }
    return lines;
  }

  /** up or down, or to the side at the same height, where another team stands there now */
  static #way(was: Box, box: Box): string {
    if (box.y !== was.y) return box.y < was.y ? "up" : "down";
    return box.x < was.x ? "left" : "right";
  }
}
