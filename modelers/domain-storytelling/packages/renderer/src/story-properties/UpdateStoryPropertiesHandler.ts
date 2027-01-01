import type CommandHandler from "diagram-js/lib/command/CommandHandler";
import type { StoryProperties, StoryScope } from "./story-properties.js";

/**
 * egon-core's service `domainStoryPropertiesService`, as far as the suite calls it: it holds what
 * an import read beside the elements and an export writes back. It is internal to egon-core, whose
 * API offers no change of it yet (egon-core#507).
 */
export interface EgonPropertiesService {
  getTitle(): string;
  getDescription(): string;
  getScope(): StoryScope | undefined;
  getVersion(): string;
  getUnknownFields(): { readonly scope: Readonly<Record<string, unknown>> };
  setProperties(
    title: string,
    description: string,
    scope: StoryScope | undefined,
    version: string,
    unknownFields: ReturnType<EgonPropertiesService["getUnknownFields"]>,
  ): void;
}

interface HeldProperties {
  readonly title: string;
  readonly description: string;
  readonly scope: StoryScope | undefined;
}

export interface UpdateStoryPropertiesContext {
  readonly properties: StoryProperties;
  /** What egon-core held before, for the undo. */
  replaced?: HeldProperties;
}

/** Writes the story's properties as one undo step; the version and the unknown fields stay. */
export default class UpdateStoryPropertiesHandler implements CommandHandler {
  static $inject = ["domainStoryPropertiesService"];

  constructor(private readonly held: EgonPropertiesService) {}

  execute(context: UpdateStoryPropertiesContext): [] {
    const { title, description, scope } = context.properties;
    context.replaced = {
      title: this.held.getTitle(),
      description: this.held.getDescription(),
      scope: this.held.getScope(),
    };
    this.#write({ title, description, scope: this.#scopeToHold(scope) });
    return [];
  }

  revert(context: UpdateStoryPropertiesContext): [] {
    if (context.replaced) this.#write(context.replaced);
    return [];
  }

  #write({ title, description, scope }: HeldProperties): void {
    this.held.setProperties(
      title,
      description,
      scope,
      this.held.getVersion(),
      this.held.getUnknownFields(),
    );
  }

  /**
   * A story without a scope value states no scope, unless its scope was empty before or has fields
   * egon-core does not know, which it writes only into a scope that is there.
   */
  #scopeToHold(scope: StoryScope): StoryScope | undefined {
    const stated = Object.fromEntries(
      Object.entries(scope).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(stated).length > 0) return stated;
    const before = this.held.getScope();
    const staysEmpty =
      before !== undefined && Object.values(before).every((value) => value === undefined);
    const hasUnknownFields = Object.keys(this.held.getUnknownFields().scope).length > 0;
    return staysEmpty || hasUnknownFields ? {} : undefined;
  }
}
