import type { FreeArea } from "@miragon/modeler-api";

/**
 * What every editor session of one client shares. egon-core builds a session anew for an import
 * rehearsal, a visual export and an import it cannot apply in place, each with fresh instances of
 * the modules a host adds: a setting that must outlive one session lives here, not in a service.
 */
export interface StoryClientState {
  /** The edit lock; a viewer holds it for good. */
  readOnly: boolean;
  /** A viewer's lock, which `setReadOnly(false)` does not lift. */
  readonly lockedForGood: boolean;
  readonly freeArea: FreeArea | undefined;
}

/** The injector name of the shared state. */
export const STORY_CLIENT_STATE = "domainStoryClientState";
