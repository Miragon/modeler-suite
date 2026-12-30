import KeyboardMoveSelection from "diagram-js/lib/features/keyboard-move-selection/KeyboardMoveSelection";
import type Keyboard from "diagram-js/lib/features/keyboard/Keyboard";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Rules from "diagram-js/lib/features/rules/Rules";
import type Selection from "diagram-js/lib/features/selection/Selection";

/**
 * diagram-js's arrow keys for the selected actors, work objects, groups and annotations. An
 * activity follows its two ends by itself; handed over, diagram-js would lay it out anew and drop
 * the bends the user drew.
 */
export default class StoryArrowKeys extends KeyboardMoveSelection {
  static override $inject = ["keyboard", "modeling", "rules", "selection"];

  constructor(keyboard: Keyboard, modeling: Modeling, rules: Rules, selection: Selection) {
    const shapes = {
      get: () => selection.get().filter((element) => !("waypoints" in element)),
    };
    super({}, keyboard, modeling, rules, shapes as Selection);
  }
}
