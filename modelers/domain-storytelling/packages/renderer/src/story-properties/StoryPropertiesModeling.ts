import type CommandStack from "diagram-js/lib/command/CommandStack";
import { STORY_SCOPE_FIELDS } from "@miragon/domain-storytelling-schema-model";
import type { StoryProperties } from "./story-properties.js";
import UpdateStoryPropertiesHandler, {
  type EgonPropertiesService,
  type UpdateStoryPropertiesContext,
} from "./UpdateStoryPropertiesHandler.js";

const UPDATE_COMMAND = "domainStory.updateProperties";

/**
 * Reads and changes the title, the description and the scope of the session's story. The change is
 * a command, so it is one undo step, a content change for the host and refused by egon-core's lock.
 * All of it goes with egon-core#507, which asks for this in egon-core's API.
 */
export default class StoryPropertiesModeling {
  static $inject = ["commandStack", "domainStoryPropertiesService"];

  constructor(
    private readonly commandStack: CommandStack,
    private readonly held: EgonPropertiesService,
  ) {
    commandStack.registerHandler(UPDATE_COMMAND, UpdateStoryPropertiesHandler as never);
  }

  read(): StoryProperties {
    return {
      title: this.held.getTitle(),
      description: this.held.getDescription(),
      scope: { ...this.held.getScope() },
    };
  }

  /** Properties the story has already add no step to the history. */
  update(properties: StoryProperties): void {
    if (StoryPropertiesModeling.#areSame(properties, this.read())) return;
    const context: UpdateStoryPropertiesContext = { properties };
    this.commandStack.execute(UPDATE_COMMAND, context);
  }

  static #areSame(left: StoryProperties, right: StoryProperties): boolean {
    return (
      left.title === right.title &&
      left.description === right.description &&
      STORY_SCOPE_FIELDS.every(({ name }) => left.scope[name] === right.scope[name])
    );
  }
}
