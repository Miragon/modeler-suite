import type { StoryScopeFieldName } from "@miragon/domain-storytelling-schema-model";

/** A story's scope as its file holds it; a value need not be one the editor offers. */
export type StoryScope = Readonly<Partial<Record<StoryScopeFieldName, string>>>;

/** What a story says about itself beside its elements. */
export interface StoryProperties {
  readonly title: string;
  readonly description: string;
  readonly scope: StoryScope;
}
